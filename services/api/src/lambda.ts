// AWS Lambda entry point. Behind an API Gateway HTTP API (payload v2) it runs the same router the
// local server uses; invoked by EventBridge Scheduler with { job } it runs a background job.
import { NoopScheduler } from './adapters/aws/noopScheduler';
import { loadConfig } from './config';
import { createContext } from './context';
import { errorResult, type ApiEvent, type ApiResult } from './http';
import { registerJobs } from './jobs';
import { createRouter } from './router';
import { AppError } from '@sss/shared';

// Built once per container, reused across invocations.
const ctx = createContext(loadConfig());
const router = createRouter(ctx);
registerJobs(ctx);
const jobs = (ctx.scheduler as NoopScheduler).jobs;

type SchedulerEvent = { job: string };

export async function handler(event: ApiEvent | SchedulerEvent): Promise<ApiResult | { ran: string }> {
  if ('job' in event) {
    const job = jobs.get(event.job);
    if (!job) throw new Error(`Unknown job ${event.job}`);
    await job.run();
    return { ran: event.job };
  }
  // CORS preflight: API Gateway adds the CORS headers; the function just has to say yes.
  if (event.requestContext?.http?.method === 'OPTIONS') return { statusCode: 204, headers: {}, body: '' };
  if (event.requestContext?.http?.method === 'GET' && event.rawPath === '/health') {
    return { statusCode: 200, headers: { 'content-type': 'application/json' }, body: '{"ok":true}' };
  }
  try {
    return await router.handle(event);
  } catch (err) {
    ctx.log(`[error] ${err instanceof Error ? err.name : 'unknown'}`);
    return errorResult(new AppError('INTERNAL_ERROR', 'Something went wrong. Please try again.'));
  }
}

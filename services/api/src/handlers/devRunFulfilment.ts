import { AppError } from '@sss/shared';
import { ok } from '../http';
import { runFulfilmentSimulator } from '../jobs';
import { opsRoute } from '../route';

/**
 * POST /dev/jobs/fulfilment/run: LOCAL DEVELOPMENT ONLY, for demos. Runs the fulfilment simulator
 * once, right now (orders still wait their normal time between steps). Not registered unless
 * APP_ENV=local, and it needs an ops token.
 */
export const devRunFulfilment = opsRoute('devRunFulfilment', async ({ ctx }) => {
  if (ctx.config.appEnv !== 'local') throw new AppError('NOT_FOUND', 'Not found.');
  const { advanced } = await runFulfilmentSimulator(ctx);
  return ok({ job: 'fulfilment', advanced });
});

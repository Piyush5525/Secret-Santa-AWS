import type { ScheduledJob, Scheduler } from '../../ports/scheduler';

/**
 * On AWS nothing runs on a timer inside the function: Amazon EventBridge Scheduler invokes the
 * Lambda with `{ "job": "<name>" }` and lambda.ts runs the matching job. This scheduler only
 * remembers the registered jobs so lambda.ts can look them up by name.
 */
export class NoopScheduler implements Scheduler {
  readonly jobs = new Map<string, ScheduledJob>();
  register(job: ScheduledJob): void {
    this.jobs.set(job.name, job);
  }
  start(): void {}
  stop(): void {}
}

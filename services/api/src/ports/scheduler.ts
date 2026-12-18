/** A recurring job. `run` is a plain function, so it can later run from any timer (EventBridge). */
export interface ScheduledJob {
  name: string;
  /** How often to run, in milliseconds. */
  everyMs: number;
  run(): Promise<unknown>;
}

/**
 * Registers recurring jobs. The local adapter uses `setInterval`; Amazon EventBridge Scheduler
 * can replace it later by invoking the same job functions.
 */
export interface Scheduler {
  register(job: ScheduledJob): void;
  /** Starts every registered job (each also runs once straight away). */
  start(): void;
  stop(): void;
}

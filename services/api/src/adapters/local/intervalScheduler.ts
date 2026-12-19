import type { ScheduledJob, Scheduler } from '../../ports/scheduler';

/**
 * Runs jobs with `setInterval`. A job never overlaps itself (a slow run makes the next tick wait),
 * and a failing job never stops the timer or the other jobs: only its name and the error type are
 * logged, so no personal data can reach the log.
 */
export class IntervalScheduler implements Scheduler {
  private readonly jobs: ScheduledJob[] = [];
  private timers: Array<ReturnType<typeof setInterval>> = [];
  private readonly running = new Set<string>();

  constructor(private readonly log: (line: string) => void = console.log) {}

  register(job: ScheduledJob): void {
    if (this.jobs.some((j) => j.name === job.name)) {
      throw new Error(`A job named ${job.name} is already registered.`);
    }
    this.jobs.push(job);
  }

  start(): void {
    if (this.timers.length > 0) return; // already started
    for (const job of this.jobs) {
      this.timers.push(setInterval(() => void this.tick(job), job.everyMs));
      void this.tick(job);
    }
  }

  stop(): void {
    for (const timer of this.timers) clearInterval(timer);
    this.timers = [];
  }

  /** One run of one job. Exposed so tests can run a job exactly once without timers. */
  async tick(job: ScheduledJob): Promise<void> {
    if (this.running.has(job.name)) return;
    this.running.add(job.name);
    try {
      await job.run();
    } catch (err) {
      this.log(`[scheduler] job ${job.name} failed ${err instanceof Error ? err.name : 'unknown'}`);
    } finally {
      this.running.delete(job.name);
    }
  }
}

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { IntervalScheduler } from '../../src/adapters/local/intervalScheduler';
import { jobIntervals, registerJobs } from '../../src/jobs';
import type { Context } from '../../src/context';
import type { ScheduledJob } from '../../src/ports/scheduler';

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

function counter(name: string, everyMs: number, run?: () => Promise<unknown>) {
  const job = { name, everyMs, calls: 0, run: async () => {} } as ScheduledJob & { calls: number };
  job.run = async () => {
    job.calls++;
    await run?.();
  };
  return job;
}

describe('IntervalScheduler', () => {
  it('runs each job once at start, then on its own interval', async () => {
    const logs: string[] = [];
    const s = new IntervalScheduler((l) => logs.push(l));
    const fast = counter('fast', 1000);
    const slow = counter('slow', 5000);
    s.register(fast);
    s.register(slow);
    s.start();
    await vi.advanceTimersByTimeAsync(0);
    expect([fast.calls, slow.calls]).toEqual([1, 1]);

    await vi.advanceTimersByTimeAsync(5000);
    expect([fast.calls, slow.calls]).toEqual([6, 2]);
    s.stop();
  });

  it('stops, and can be started again; starting twice does not double the timers', async () => {
    const s = new IntervalScheduler(() => {});
    const job = counter('j', 1000);
    s.register(job);
    s.start();
    s.start();
    await vi.advanceTimersByTimeAsync(3000);
    expect(job.calls).toBe(4); // 1 at start + 3 ticks, not doubled
    s.stop();
    await vi.advanceTimersByTimeAsync(10_000);
    expect(job.calls).toBe(4);
    s.start();
    await vi.advanceTimersByTimeAsync(1000);
    expect(job.calls).toBe(6);
    s.stop();
  });

  it('never overlaps a job with itself', async () => {
    const s = new IntervalScheduler(() => {});
    let active = 0;
    let maxActive = 0;
    const job = counter('slow-job', 1000, async () => {
      active++;
      maxActive = Math.max(maxActive, active);
      await new Promise((r) => setTimeout(r, 3500));
      active--;
    });
    s.register(job);
    s.start();
    await vi.advanceTimersByTimeAsync(10_000);
    expect(maxActive).toBe(1);
    expect(job.calls).toBeLessThan(5); // ticks during a run were skipped
    s.stop();
  });

  it('keeps going when a job fails, and logs only its name and the error type', async () => {
    const logs: string[] = [];
    const s = new IntervalScheduler((l) => logs.push(l));
    const bad = counter('bad', 1000, async () => {
      throw new TypeError('secret address 12 Hidden Lane');
    });
    const good = counter('good', 1000);
    s.register(bad);
    s.register(good);
    s.start();
    await vi.advanceTimersByTimeAsync(2000);
    expect(good.calls).toBe(3);
    expect(bad.calls).toBe(3);
    expect(logs).toContain('[scheduler] job bad failed TypeError');
    expect(logs.join('\n')).not.toContain('Hidden Lane');
    s.stop();
  });

  it('refuses two jobs with the same name', () => {
    const s = new IntervalScheduler(() => {});
    s.register(counter('same', 1000));
    expect(() => s.register(counter('same', 2000))).toThrow(/already registered/);
  });
});

describe('job schedule', () => {
  it('demo mode is fast; real mode checks every 5 minutes and reminds once a day', () => {
    expect(jobIntervals('demo')).toEqual({ fulfilmentMs: 5_000, remindersMs: 120_000 });
    expect(jobIntervals('real')).toEqual({ fulfilmentMs: 300_000, remindersMs: 86_400_000 });
  });

  it('registers the simulator and the reminders with the scheduler', () => {
    const registered: ScheduledJob[] = [];
    const ctx = {
      config: { fulfilmentSpeed: 'demo' },
      scheduler: { register: (j: ScheduledJob) => registered.push(j), start() {}, stop() {} },
    } as unknown as Context;
    registerJobs(ctx);
    expect(registered.map((j) => [j.name, j.everyMs])).toEqual([
      ['fulfilment-simulator', 5_000],
      ['reminders', 120_000],
    ]);
  });
});

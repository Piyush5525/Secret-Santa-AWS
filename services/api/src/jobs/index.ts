import type { Context } from '../context';
import { runFulfilmentSimulator } from './fulfilmentSimulator';
import { runReminders } from './reminders';

export { runFulfilmentSimulator } from './fulfilmentSimulator';
export { runReminders } from './reminders';

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;

/**
 * How often each job runs. Demo mode is fast so a whole gift can be watched arriving in a couple
 * of minutes; otherwise the simulator checks every 5 minutes and reminders go out once a day.
 */
export function jobIntervals(speed: 'demo' | 'real') {
  return speed === 'demo'
    ? { fulfilmentMs: 5_000, remindersMs: 2 * MINUTE }
    : { fulfilmentMs: 5 * MINUTE, remindersMs: DAY };
}

/** Registers the recurring jobs with the context's scheduler. Call `ctx.scheduler.start()` after. */
export function registerJobs(ctx: Context): void {
  const { fulfilmentMs, remindersMs } = jobIntervals(ctx.config.fulfilmentSpeed);
  ctx.scheduler.register({
    name: 'fulfilment-simulator',
    everyMs: fulfilmentMs,
    run: () => runFulfilmentSimulator(ctx),
  });
  ctx.scheduler.register({
    name: 'reminders',
    everyMs: remindersMs,
    run: () => runReminders(ctx),
  });
}

import { AppError } from '@sss/shared';
import { ok } from '../http';
import { runReminders } from '../jobs';
import { opsRoute } from '../route';

/**
 * POST /dev/jobs/reminders/run?force=true: LOCAL DEVELOPMENT ONLY, for demos. Runs the reminders
 * job right now. With force=true it ignores the once-a-day rule, so a fun reminder can be
 * triggered on camera. The route is not registered unless APP_ENV=local, and it needs an ops
 * token; this check is a second lock.
 */
export const devRunReminders = opsRoute('devRunReminders', async ({ ctx, query }) => {
  if (ctx.config.appEnv !== 'local') throw new AppError('NOT_FOUND', 'Not found.');
  const force = query.force === 'true';
  const { sent } = await runReminders(ctx, { force });
  return ok({ job: 'reminders', force, sent });
});

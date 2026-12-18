import { AppError } from '@sss/shared';
import { ok } from '../http';
import { userRoute } from '../route';
import { param, requireOrganizer } from '../services/access';

/**
 * POST /events/:id/draw/reset: LOCAL DEVELOPMENT ONLY. Clears every assignment and sets the event
 * back to OPEN, so a draw that failed halfway can be run again. The route is not even registered
 * unless APP_ENV=local; this check is a second lock. It refuses once any order exists.
 */
export const drawReset = userRoute('drawReset', async ({ ctx, user, params }) => {
  if (ctx.config.appEnv !== 'local') throw new AppError('NOT_FOUND', 'Not found.');
  const { event } = await requireOrganizer(ctx, user, param(params, 'id'));

  const orders = await ctx.repo.listEventOrders(event.eventId);
  if (orders.length > 0) {
    throw new AppError('ORDER_LOCKED', 'Gifts are already ordered, so the draw cannot be reset.');
  }
  await ctx.repo.resetDraw(event.eventId);
  ctx.log(`[draw] reset event=${event.eventId}`);
  return ok({ status: 'OPEN' });
});

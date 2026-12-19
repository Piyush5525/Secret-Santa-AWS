import { AppError, validateReview } from '@sss/shared';
import { toIncomingDto } from '../dto/member';
import { ok } from '../http';
import { RepoConflict } from '../ports/repository';
import { userRoute } from '../route';
import { param, requireMember } from '../services/access';
import { buildNotification } from '../services/notify';

/**
 * POST /events/:id/me/incoming/review: after the gift is DELIVERED the receiver leaves a star
 * rating (1-5) and an optional short note, once. The Santa is told and sees the review on their
 * match; neither side ever learns who the other is.
 */
export const postReview = userRoute('postReview', async ({ ctx, user, params, body }) => {
  const { event, member } = await requireMember(ctx, user, param(params, 'id'));
  const input = validateReview(body);

  const order = await ctx.repo.getOrderByReceiver(event.eventId, member.memberId);
  if (!order || order.status !== 'DELIVERED') {
    throw new AppError('NOT_DELIVERED', 'You can review once your gift has been delivered.');
  }
  if (order.review) throw new AppError('ALREADY_REVIEWED', 'You have already reviewed this gift.');

  const review = { ...input, at: ctx.now().toISOString() };
  const toSanta = await buildNotification(ctx, order.giverId, 'GIFT_REVIEW');
  try {
    await ctx.repo.setOrderReview(order.orderId, review, [toSanta]);
  } catch (err) {
    if (err instanceof RepoConflict && err.reason === 'ALREADY_REVIEWED') {
      throw new AppError('ALREADY_REVIEWED', 'You have already reviewed this gift.');
    }
    if (err instanceof RepoConflict && err.reason === 'STATUS_CHANGED') {
      throw new AppError('NOT_DELIVERED', 'You can review once your gift has been delivered.');
    }
    throw err;
  }

  const product = await ctx.repo.getProduct(order.productId);
  return ok(toIncomingDto({ ...order, review }, product));
});

import { AppError, validateReaction } from '@sss/shared';
import { toIncomingDto } from '../dto/member';
import { ok } from '../http';
import { RepoConflict } from '../ports/repository';
import { userRoute } from '../route';
import { param, requireMember } from '../services/access';
import { buildNotification } from '../services/notify';

/**
 * POST /events/:id/me/incoming/reaction: the receiver reacts to the gift they unboxed, with one
 * of the fixed REACTIONS. Allowed once, and only after DELIVERED. The Santa gets a notification
 * and sees the reaction on their match. Nothing about the Santa comes back to the receiver: the
 * response is the same "incoming gift" view the receiver already had, plus their own reaction.
 */
export const postReaction = userRoute('postReaction', async ({ ctx, user, params, body }) => {
  const { event, member } = await requireMember(ctx, user, param(params, 'id'));
  const reactionId = validateReaction(body);

  const order = await ctx.repo.getOrderByReceiver(event.eventId, member.memberId);
  if (!order || order.status !== 'DELIVERED') {
    throw new AppError('NOT_DELIVERED', 'You can react once your gift has been delivered.');
  }
  if (order.reaction) {
    throw new AppError('ALREADY_REACTED', 'You have already reacted to this gift.');
  }

  const reaction = { reactionId, at: ctx.now().toISOString() };
  const toSanta = await buildNotification(ctx, order.giverId, 'GIFT_REACTION');
  try {
    await ctx.repo.setOrderReaction(order.orderId, reaction, [toSanta]);
  } catch (err) {
    if (err instanceof RepoConflict && err.reason === 'ALREADY_REACTED') {
      throw new AppError('ALREADY_REACTED', 'You have already reacted to this gift.');
    }
    if (err instanceof RepoConflict && err.reason === 'STATUS_CHANGED') {
      throw new AppError('NOT_DELIVERED', 'You can react once your gift has been delivered.');
    }
    throw err;
  }

  const product = await ctx.repo.getProduct(order.productId);
  return ok(toIncomingDto({ ...order, reaction }, product));
});

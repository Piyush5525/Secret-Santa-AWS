import { AppError, validateAmazonLink } from '@sss/shared';
import { ok } from '../http';
import { RepoConflict } from '../ports/repository';
import { userRoute } from '../route';
import { param, requireMember } from '../services/access';

/**
 * PUT /events/:id/me/order/link: the Santa attaches (or removes, with null) the Amazon link for
 * the gift they ordered. Only the giver of that order can do this; only Amazon links are kept.
 */
export const putOrderLink = userRoute('putOrderLink', async ({ ctx, user, params, body }) => {
  const { event, member } = await requireMember(ctx, user, param(params, 'id'));
  const amazonUrl = validateAmazonLink(body);
  const order = await ctx.repo.getOrderByGiver(event.eventId, member.memberId);
  if (!order) throw new AppError('NOT_FOUND', 'You have not ordered a gift yet.');
  try {
    await ctx.repo.setOrderLink(order.orderId, amazonUrl);
  } catch (err) {
    if (err instanceof RepoConflict) throw new AppError('ORDER_LOCKED', 'This order can no longer change.');
    throw err;
  }
  return ok({ amazonUrl });
});

import { checkProductAllowed } from '@sss/core';
import { AppError, normalizeAmazonUrl, validateProductId, type OrderRecord } from '@sss/shared';
import { created } from '../http';
import { RepoConflict } from '../ports/repository';
import { userRoute } from '../route';
import { param, requireMember } from '../services/access';
import { loadMyReceiver } from '../services/receiver';

/**
 * POST /events/:id/me/order: the platform places the order for my receiver. The backend itself
 * rejects disliked-category and over-budget products (the UI hiding them is not enough), copies
 * the receiver's address into the order, and tells the receiver only "a gift is on its way".
 */
export const placeOrder = userRoute('placeOrder', async ({ ctx, user, params, body }) => {
  const { event, member } = await requireMember(ctx, user, param(params, 'id'));
  const productId = validateProductId(body);
  // Optional: the Santa's Amazon link for the same gift. Anything that is not an Amazon link is refused.
  const rawLink = (body as { amazonUrl?: unknown } | null)?.amazonUrl;
  const amazonUrl = rawLink === undefined || rawLink === null || rawLink === '' ? null : normalizeAmazonUrl(rawLink);
  if (rawLink !== undefined && rawLink !== null && rawLink !== '' && amazonUrl === null) {
    throw new AppError('VALIDATION_ERROR', 'Paste a link from Amazon (https://...).', { amazonUrl: 'Paste a link from Amazon (https://...).' });
  }
  const mine = await loadMyReceiver(ctx, event, member);

  if (await ctx.repo.getOrderByGiver(event.eventId, member.memberId)) {
    throw new AppError('ALREADY_ORDERED', 'You have already ordered a gift.');
  }

  const catalog = await ctx.repo.listProducts();
  const verdict = checkProductAllowed(productId, catalog, mine.profile, event.budgetInr);
  if (verdict === 'OVER_BUDGET') throw new AppError('OVER_BUDGET', 'That gift is over the budget.');
  if (verdict !== 'OK') {
    throw new AppError(
      'PRODUCT_NOT_ALLOWED',
      'That gift does not suit your receiver. Pick one from the list.',
    );
  }

  const shipTo = await ctx.repo.getPrivateInfo(mine.receiver.memberId);
  if (!shipTo)
    throw new AppError('PROFILE_INCOMPLETE', 'Your match has not finished their profile.');

  const at = ctx.now().toISOString();
  const order: OrderRecord = {
    orderId: ctx.newId(),
    eventId: event.eventId,
    giverId: member.memberId,
    receiverId: mine.receiver.memberId,
    productId,
    status: 'PLACED',
    shipTo, // a copy, so later profile changes cannot redirect a parcel in transit
    history: [{ status: 'PLACED', at }],
    createdAt: at,
    ...(amazonUrl ? { amazonUrl } : {}),
  };

  try {
    // The receiver is deliberately NOT told now. Their "on its way" notice is sent when the gift
    // is packed (by the simulator or ops), so nothing the receiver sees happens at the moment
    // the Santa clicked "order".
    await ctx.repo.placeOrder(order, []);
  } catch (err) {
    if (err instanceof RepoConflict && err.reason === 'ALREADY_ORDERED') {
      throw new AppError('ALREADY_ORDERED', 'You have already ordered a gift.');
    }
    throw err;
  }
  return created({ orderId: order.orderId, status: order.status });
});

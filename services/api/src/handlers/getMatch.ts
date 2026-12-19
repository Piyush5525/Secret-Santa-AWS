import { toMatchDto } from '../dto/member';
import { ok } from '../http';
import { userRoute } from '../route';
import { param, requireMember } from '../services/access';
import { loadMyReceiver } from '../services/receiver';

/** GET /events/:id/me/match: the receiver's nickname and tastes, the budget and the order-by date. */
export const getMatch = userRoute('getMatch', async ({ ctx, user, params }) => {
  const { event, member } = await requireMember(ctx, user, param(params, 'id'));
  const mine = await loadMyReceiver(ctx, event, member);

  const [wishlist, order] = await Promise.all([
    ctx.repo.getProducts(mine.wishlistIds),
    ctx.repo.getOrderByGiver(event.eventId, member.memberId),
  ]);
  const product = order ? await ctx.repo.getProduct(order.productId) : null;

  return ok(
    toMatchDto({
      event,
      receiver: mine.receiver,
      prefs: mine.prefs,
      wishlist,
      ...(order && product ? { myOrder: { order, product } } : {}),
    }),
  );
});

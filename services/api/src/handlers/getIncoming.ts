import { toIncomingDto } from '../dto/member';
import { ok } from '../http';
import { userRoute } from '../route';
import { param, requireMember } from '../services/access';

/**
 * GET /events/:id/me/incoming: "no gift yet", "on its way" or "delivered". The product name only
 * appears once it is DELIVERED, and nothing here identifies the giver.
 */
export const getIncoming = userRoute('getIncoming', async ({ ctx, user, params }) => {
  const { event, member } = await requireMember(ctx, user, param(params, 'id'));
  const order = await ctx.repo.getOrderByReceiver(event.eventId, member.memberId);
  const product = order?.status === 'DELIVERED' ? await ctx.repo.getProduct(order.productId) : null;
  return ok(toIncomingDto(order, product));
});

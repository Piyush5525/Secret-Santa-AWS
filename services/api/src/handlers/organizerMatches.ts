import type { Product } from '@sss/shared';
import { toOrganizerMatchDto } from '../dto/organizer';
import { ok } from '../http';
import { userRoute } from '../route';
import { isDrawn, param, requireOrganizer } from '../services/access';

/**
 * GET /events/:id/organizer/matches: who gives to whom (real names), the gift each Santa chose,
 * its price, the order tracker, the delivery day and any reaction or review. Organizer only.
 * Empty before the draw.
 */
export const organizerMatches = userRoute('organizerMatches', async ({ ctx, user, params }) => {
  const { event } = await requireOrganizer(ctx, user, param(params, 'id'));
  const base = { giftDay: event.giftDay, orderBy: event.orderBy, budgetInr: event.budgetInr };
  if (!isDrawn(event)) return ok({ ...base, matches: [] });

  const [assignments, orders] = await Promise.all([
    ctx.repo.listAssignments(event.eventId),
    ctx.repo.listEventOrders(event.eventId),
  ]);
  const byGiver = new Map(orders.map((o) => [o.giverId, o]));
  const productIds = [...new Set(orders.map((o) => o.productId))];
  const products = new Map<string, Product>((await ctx.repo.getProducts(productIds)).map((p) => [p.productId, p]));
  const nameOf = async (memberId: string) => (await ctx.repo.getPrivateInfo(memberId))?.realName ?? 'Someone';

  const matches = await Promise.all(
    assignments.map(async (a) => {
      const order = byGiver.get(a.giverId) ?? null;
      const [giver, receiver] = await Promise.all([nameOf(a.giverId), nameOf(a.receiverId)]);
      return toOrganizerMatchDto(giver, receiver, order, order ? (products.get(order.productId) ?? null) : null);
    }),
  );
  matches.sort((x, y) => x.giverName.localeCompare(y.giverName));
  return ok({ ...base, matches });
});

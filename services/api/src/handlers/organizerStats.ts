import { toOrganizerStatsDto } from '../dto/organizer';
import { ok } from '../http';
import { userRoute } from '../route';
import { isDrawn, param, requireOrganizer } from '../services/access';

/**
 * GET /events/:id/organizer/stats: counts only. Nothing about who gives to whom.
 * Cancelled orders are not counted. "notOrdered" is 0 until the draw, then the active members
 * who have no live order yet.
 */
export const organizerStats = userRoute('organizerStats', async ({ ctx, user, params }) => {
  const { event } = await requireOrganizer(ctx, user, param(params, 'id'));
  const [members, orders] = await Promise.all([
    ctx.repo.listMembers(event.eventId),
    ctx.repo.listEventOrders(event.eventId),
  ]);
  const active = members.filter((m) => m.status === 'ACTIVE');
  const count = (...statuses: string[]) => orders.filter((o) => statuses.includes(o.status)).length;

  return ok(
    toOrganizerStatsDto({
      joined: active.length,
      profilesDone: active.filter((m) => m.profileDone).length,
      notOrdered: isDrawn(event) ? Math.max(0, active.length - orders.length) : 0,
      placed: count('PLACED', 'PACKED'),
      shipped: count('SHIPPED'),
      delivered: count('DELIVERED'),
    }),
  );
});

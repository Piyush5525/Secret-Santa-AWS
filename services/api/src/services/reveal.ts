import type { EventRecord, MemberRecord, RevealDto } from '@sss/shared';
import type { Context } from '../context';
import { toRevealDto } from '../dto/reveal';

/** Loads what the "Guess your Santa" view needs for one member and builds it. */
export async function loadReveal(
  ctx: Context,
  event: EventRecord,
  me: MemberRecord,
): Promise<RevealDto> {
  const incoming = await ctx.repo.getOrderByReceiver(event.eventId, me.memberId);
  if (!event.revealedAt) {
    return toRevealDto({ event, me, members: [], orders: [], incoming, assignedGiverId: null });
  }
  const [members, orders, assignment] = await Promise.all([
    ctx.repo.listMembers(event.eventId),
    ctx.repo.listEventOrders(event.eventId),
    ctx.repo.getAssignmentByReceiver(event.eventId, me.memberId),
  ]);
  const live = incoming && incoming.status !== 'CANCELLED' ? incoming : null;
  return toRevealDto({
    event,
    me,
    members,
    orders,
    incoming: live,
    assignedGiverId: assignment?.giverId ?? null,
  });
}

import { repairDropout } from '@sss/core';
import { AppError, type NotificationRecord, type OrderStatus } from '@sss/shared';
import { ok } from '../http';
import { RepoConflict } from '../ports/repository';
import { userRoute } from '../route';
import { param, requireMember } from '../services/access';
import { buildNotification } from '../services/notify';

/**
 * POST /events/:id/me/leave. Before the draw this just removes the member. After the draw it
 * repairs the loop so that usually only one giver gets a new person.
 * Everything the repair writes is applied in one transaction. The organizer cannot leave.
 */
export const leaveEvent = userRoute('leaveEvent', async ({ ctx, user, params }) => {
  const { event, member } = await requireMember(ctx, user, param(params, 'id'));
  if (member.role === 'ORGANIZER') {
    throw new AppError('FORBIDDEN', 'The organizer cannot leave the event.');
  }

  if (event.status === 'OPEN') {
    await ctx.repo.updateMember(event.eventId, member.memberId, { status: 'LEFT' });
    return ok({ status: 'LEFT' });
  }

  const [members, assignmentRows, orders, rules] = await Promise.all([
    ctx.repo.listMembers(event.eventId),
    ctx.repo.listAssignments(event.eventId),
    ctx.repo.listEventOrders(event.eventId),
    ctx.repo.listRules(event.eventId),
  ]);

  // Once a gift for me has shipped (or arrived), it is on its way to my address: leaving now would
  // strand a parcel. (A gift *I* sent that has shipped is fine: the receiver keeps it.)
  const giftToMe = orders.find((o) => o.receiverId === member.memberId);
  if (giftToMe && (giftToMe.status === 'SHIPPED' || giftToMe.status === 'DELIVERED')) {
    throw new AppError(
      'ORDER_LOCKED',
      "A gift is already on its way to you, so you can't leave now.",
    );
  }

  const orderStatus = new Map<string, OrderStatus>(orders.map((o) => [o.giverId, o.status]));
  const orderIdOf = new Map(orders.map((o) => [o.giverId, o.orderId]));

  const repair = repairDropout({
    leaverId: member.memberId,
    assignments: new Map(assignmentRows.map((a) => [a.giverId, a.receiverId])),
    activeMemberIds: members
      .filter((m) => m.status === 'ACTIVE' && m.memberId !== member.memberId)
      .map((m) => m.memberId),
    rules,
    orders: orderStatus,
    rng: ctx.random,
  });
  if (!repair.ok) {
    throw new AppError(
      'REPAIR_REQUIRES_REDRAW',
      'Leaving now would break the exchange. Please ask the organizer to sort it out first.',
    );
  }
  ctx.log(`[repair] event=${event.eventId} tier=${repair.tier} changed=${repair.changes.length}`);

  // Fun, anonymous notices: the changed givers, the freed giver, and a "re-sent" note for the receiver.
  const notifications: NotificationRecord[] = await Promise.all([
    ...repair.notifyGivers.map((id) => buildNotification(ctx, id, 'MATCH_CHANGED')),
    ...repair.freedGivers.map((id) => buildNotification(ctx, id, 'GIVER_FREED')),
    ...repair.resendNoticeTo.map((id) => buildNotification(ctx, id, 'GIFT_RESENT')),
  ]);

  try {
    await ctx.repo.applyRepair({
      eventId: event.eventId,
      leaverId: member.memberId,
      at: ctx.now().toISOString(),
      putAssignments: repair.changes.map((c) => ({
        giverId: c.giverId,
        receiverId: c.receiverId,
        threadId: ctx.newId(), // a fresh private thread for every new pair
      })),
      deleteGiverIds: [member.memberId, ...repair.freedGivers],
      deleteReceiverIds: [member.memberId],
      cancelOrderIds: repair.cancelOrdersOfGivers.flatMap((g) => orderIdOf.get(g) ?? []),
      notifications,
    });
  } catch (err) {
    if (err instanceof RepoConflict && err.reason === 'STATUS_CHANGED') {
      throw new AppError('ORDER_LOCKED', 'A gift just shipped. Please try again in a moment.');
    }
    throw err;
  }
  return ok({ status: 'LEFT' });
});

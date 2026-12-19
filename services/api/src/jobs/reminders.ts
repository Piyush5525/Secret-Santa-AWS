import type { EventRecord, MemberRecord } from '@sss/shared';
import type { Context } from '../context';
import type { MessageKind } from '../ports/messageWriter';
import { daysBetween, todayInIndia } from '../services/dates';
import { notify, TYPE_OF } from '../services/notify';

/** The countdown starts this many days before gift day. */
export const COUNTDOWN_DAYS = 7;

type SendOnce = (member: MemberRecord, kind: MessageKind, daysLeft?: number) => Promise<void>;

/**
 * Sends the friendly nudges, at most once per kind per person per day (India time):
 *  - PROFILE_REMINDER before the draw, to members who have not finished their profile
 *  - ORDER_REMINDER after the draw, to Santas who have not ordered yet
 *  - COUNTDOWN in the last week before gift day, to everyone
 * Events whose gift day has passed are closed (DONE). Messages come from the MessageWriter and
 * never contain names or cities. Logs carry event ids and counts only.
 */
export async function runReminders(
  ctx: Context,
  options: { force?: boolean } = {},
): Promise<{ sent: number }> {
  const today = todayInIndia(ctx.now());
  let sent = 0;

  const sendOnce: SendOnce = async (member, kind, daysLeft) => {
    const type = TYPE_OF[kind];
    // `force` (dev only, for demos) skips the once-a-day rule; who gets which kind is unchanged.
    if (!options.force) {
      const recent = await ctx.repo.listNotifications(member.memberId, 50);
      if (recent.some((n) => n.type === type && todayInIndia(new Date(n.at)) === today)) return;
    }
    await notify(ctx, member.memberId, kind, daysLeft === undefined ? undefined : { daysLeft });
    sent++;
  };

  for (const event of await ctx.repo.listEvents()) {
    if (event.status === 'DONE') continue;
    try {
      await remindEvent(ctx, event, today, sendOnce);
    } catch (err) {
      // One broken event must not stop everyone else's reminders.
      ctx.log(
        `[error] reminders event=${event.eventId} ${err instanceof Error ? err.name : 'unknown'}`,
      );
    }
  }
  if (sent > 0) ctx.log(`[reminders] sent ${sent}`);
  return { sent };
}

async function remindEvent(
  ctx: Context,
  event: EventRecord,
  today: string,
  sendOnce: SendOnce,
): Promise<void> {
  const daysLeft = daysBetween(today, event.giftDay);
  if (daysLeft < 0) {
    await ctx.repo.setEventStatus(event.eventId, 'DONE'); // gift day has passed
    ctx.log(`[reminders] event=${event.eventId} closed`);
    return;
  }

  const members = (await ctx.repo.listMembers(event.eventId)).filter((m) => m.status === 'ACTIVE');

  if (event.status === 'OPEN') {
    for (const m of members) if (!m.profileDone) await sendOnce(m, 'PROFILE_REMINDER');
  } else {
    const [assignments, orders] = await Promise.all([
      ctx.repo.listAssignments(event.eventId),
      ctx.repo.listEventOrders(event.eventId),
    ]);
    const hasMatch = new Set(assignments.map((a) => a.giverId));
    const hasOrdered = new Set(orders.map((o) => o.giverId));
    for (const m of members) {
      if (hasMatch.has(m.memberId) && !hasOrdered.has(m.memberId)) {
        await sendOnce(m, 'ORDER_REMINDER');
      }
    }
  }

  if (daysLeft <= COUNTDOWN_DAYS) {
    for (const m of members) await sendOnce(m, 'COUNTDOWN', daysLeft);
  }
}

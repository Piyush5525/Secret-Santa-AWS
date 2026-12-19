import { AppError, type EventRecord, type MemberRecord } from '@sss/shared';
import type { Context } from '../context';
import type { TokenClaims } from '../ports/auth';

export interface EventAccess {
  event: EventRecord;
  member: MemberRecord;
}

const noAccess = () => new AppError('FORBIDDEN', 'You do not have access to this event.');

/**
 * The caller must be an active member of the event. Unknown events and non-members get the same
 * FORBIDDEN answer, so event ids cannot be probed.
 */
export async function requireMember(
  ctx: Context,
  user: TokenClaims,
  eventId: string | undefined,
): Promise<EventAccess> {
  if (!eventId || eventId.length > 80) throw noAccess();
  const link = await ctx.repo.getMembership(user.userId, eventId);
  if (!link) throw noAccess();
  const [event, member] = await Promise.all([
    ctx.repo.getEvent(eventId),
    ctx.repo.getMember(eventId, link.memberId),
  ]);
  if (!event || !member || member.status !== 'ACTIVE') throw noAccess();
  return { event, member };
}

export async function requireOrganizer(
  ctx: Context,
  user: TokenClaims,
  eventId: string | undefined,
): Promise<EventAccess> {
  const access = await requireMember(ctx, user, eventId);
  if (access.member.role !== 'ORGANIZER') {
    throw new AppError('FORBIDDEN', 'Only the organizer can do this.');
  }
  return access;
}

export const isDrawn = (event: EventRecord): boolean => event.status !== 'OPEN';

export function param(params: Record<string, string>, name: string): string {
  const value = params[name];
  if (!value || value.length > 100) throw new AppError('NOT_FOUND', 'Not found.');
  return value;
}

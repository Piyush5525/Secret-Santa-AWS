import {
  AppError,
  type EventRecord,
  type MemberRecord,
  type MessageRole,
  type ThreadKind,
} from '@sss/shared';
import type { Context } from '../context';
import { isDrawn } from './access';

export interface ResolvedThread {
  kind: ThreadKind;
  threadId: string;
  /** What to store as `fromRole` for a message I send: SANTA, RECEIVER, or my nickname (event chat). */
  senderRole: MessageRole | string;
  /** The person on the other end of a private chat (never sent to anyone). */
  otherMemberId?: string;
}

export function parseThread(value: string): ThreadKind {
  if (value === 'to-my-receiver' || value === 'to-my-santa' || value === 'event') return value;
  throw new AppError('NOT_FOUND', 'Unknown chat thread.');
}

const unavailable = () => new AppError('NOT_FOUND', 'This chat is not available.');

/**
 * Finds the thread id for one of my three chats. The ids are looked up inside the backend only;
 * they never reach the other person in a way that names me. A chat with someone who has left is
 * treated as gone (archived).
 */
export async function resolveThread(
  ctx: Context,
  event: EventRecord,
  me: MemberRecord,
  kind: ThreadKind,
): Promise<ResolvedThread> {
  if (kind === 'event') {
    return { kind, threadId: `EVENT-${event.eventId}`, senderRole: me.nickname };
  }
  if (!isDrawn(event)) throw new AppError('NOT_DRAWN', 'Private chats open after the draw.');

  if (kind === 'to-my-receiver') {
    const a = await ctx.repo.getAssignmentByGiver(event.eventId, me.memberId);
    if (!a) throw unavailable();
    const other = await ctx.repo.getMember(event.eventId, a.receiverId);
    if (!other || other.status !== 'ACTIVE') throw unavailable();
    return { kind, threadId: a.threadId, senderRole: 'SANTA', otherMemberId: other.memberId };
  }

  const a = await ctx.repo.getAssignmentByReceiver(event.eventId, me.memberId);
  if (!a) throw unavailable();
  const other = await ctx.repo.getMember(event.eventId, a.giverId);
  if (!other || other.status !== 'ACTIVE') throw unavailable();
  return { kind, threadId: a.threadId, senderRole: 'RECEIVER', otherMemberId: other.memberId };
}

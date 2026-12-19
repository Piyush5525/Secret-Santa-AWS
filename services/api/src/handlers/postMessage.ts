import { assertValidMessage } from '@sss/core';
import { AppError, type MessageRecord } from '@sss/shared';
import { toMessageDto } from '../dto/chat';
import { created } from '../http';
import { userRoute } from '../route';
import { param, requireMember } from '../services/access';
import { buildNotification } from '../services/notify';
import { parseThread, resolveThread } from '../services/threads';

/**
 * POST /events/:id/threads/:thread/messages. Only what the chat rules allow is accepted (anything
 * else is INVALID_MESSAGE): the Santa sends quick chats and short text; the receiver sends
 * stickers, emojis and reactions. Private messages store a role (SANTA or RECEIVER), never a sender id.
 */
export const postMessage = userRoute('postMessage', async ({ ctx, user, params, body }) => {
  const { event, member } = await requireMember(ctx, user, param(params, 'id'));
  const thread = await resolveThread(ctx, event, member, parseThread(param(params, 'thread')));
  const { message } = assertValidMessage(body, { thread: thread.kind });

  // A reaction (the receiver's) must point at one of the Santa's messages in this chat.
  if (message.replyTo !== undefined) {
    const history = await ctx.repo.listMessages(thread.threadId);
    const target = history.find((m) => m.msgId === message.replyTo);
    if (!target || target.fromRole !== 'SANTA') {
      throw new AppError('INVALID_MESSAGE', 'That message is not allowed.');
    }
  }

  const record: MessageRecord = {
    threadId: thread.threadId,
    msgId: ctx.newId(),
    at: ctx.now().toISOString(),
    fromRole: thread.senderRole,
    ...message,
  };
  await ctx.repo.addMessage(record);

  // Pop up in the other person's inbox (at most one unread chat alert per 10 minutes, so it never spams).
  if (thread.otherMemberId) {
    const recent = await ctx.repo.listNotifications(thread.otherMemberId, 20);
    const tenMinAgo = ctx.now().getTime() - 10 * 60_000;
    const alreadyAlerted = recent.some((n) => n.type === 'CHAT_MESSAGE' && !n.read && Date.parse(n.at) > tenMinAgo);
    if (!alreadyAlerted) {
      const kind = thread.senderRole === 'SANTA' ? 'CHAT_FROM_SANTA' : 'CHAT_FROM_RECEIVER';
      await ctx.repo.addNotification(await buildNotification(ctx, thread.otherMemberId, kind));
    }
  }
  return created(toMessageDto(record));
});

import { assertValidMessage } from '@sss/core';
import { AppError, type MessageRecord } from '@sss/shared';
import { toMessageDto } from '../dto/chat';
import { created } from '../http';
import { userRoute } from '../route';
import { param, requireMember } from '../services/access';
import { parseThread, resolveThread } from '../services/threads';

/**
 * POST /events/:id/threads/:thread/messages. Only what the chat rules allow is accepted (anything
 * else is INVALID_MESSAGE): the Santa sends stickers, emojis and reactions; the receiver sends
 * quick chats and short text. Private messages store a role (SANTA or RECEIVER), never a sender id.
 */
export const postMessage = userRoute('postMessage', async ({ ctx, user, params, body }) => {
  const { event, member } = await requireMember(ctx, user, param(params, 'id'));
  const thread = await resolveThread(ctx, event, member, parseThread(param(params, 'thread')));
  const { message } = assertValidMessage(body, { thread: thread.kind });

  // A reaction must point at one of the receiver's own messages in this chat.
  if (message.replyTo !== undefined) {
    const history = await ctx.repo.listMessages(thread.threadId);
    const target = history.find((m) => m.msgId === message.replyTo);
    if (!target || target.fromRole !== 'RECEIVER') {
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
  return created(toMessageDto(record));
});

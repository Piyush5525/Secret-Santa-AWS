import { assertValidMessage } from '@sss/core';
import type { MessageRecord } from '@sss/shared';
import { toMessageDto } from '../dto/chat';
import { created } from '../http';
import { userRoute } from '../route';
import { param, requireMember } from '../services/access';
import { parseThread, resolveThread } from '../services/threads';

/**
 * POST /events/:id/threads/:thread/messages. Only a question, an answer or a sticker from the
 * fixed lists is accepted (anything else is INVALID_MESSAGE). Private messages store a role
 * (SANTA or RECEIVER), never a sender id.
 */
export const postMessage = userRoute('postMessage', async ({ ctx, user, params, body }) => {
  const { event, member } = await requireMember(ctx, user, param(params, 'id'));
  const thread = await resolveThread(ctx, event, member, parseThread(param(params, 'thread')));

  // A receiver may only answer questions their Santa has actually asked in this thread.
  const askedQuestionIds: string[] = [];
  if (thread.kind === 'to-my-santa') {
    const history = await ctx.repo.listMessages(thread.threadId);
    for (const m of history) {
      if (m.fromRole === 'SANTA' && m.questionId && !m.answerId)
        askedQuestionIds.push(m.questionId);
    }
  }

  const { message } = assertValidMessage(body, { thread: thread.kind, askedQuestionIds });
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

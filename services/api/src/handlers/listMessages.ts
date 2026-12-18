import { toMessageDto } from '../dto/chat';
import { ok } from '../http';
import { userRoute } from '../route';
import { param, requireMember } from '../services/access';
import { parseThread, resolveThread } from '../services/threads';

/** GET /events/:id/threads/:thread/messages (thread = to-my-receiver | to-my-santa | event). */
export const listMessages = userRoute('listMessages', async ({ ctx, user, params }) => {
  const { event, member } = await requireMember(ctx, user, param(params, 'id'));
  const thread = await resolveThread(ctx, event, member, parseThread(param(params, 'thread')));
  const messages = await ctx.repo.listMessages(thread.threadId);
  return ok({ messages: messages.map(toMessageDto) });
});

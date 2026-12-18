import { AppError } from '@sss/shared';
import { ok } from '../http';
import { userRoute } from '../route';
import { param, requireOrganizer } from '../services/access';

/** DELETE /events/:id/rules/:ruleId: removes a rule (also what the one-tap draw fixes call). */
export const deleteRule = userRoute('deleteRule', async ({ ctx, user, params }) => {
  const { event } = await requireOrganizer(ctx, user, param(params, 'id'));
  if (event.status !== 'OPEN') {
    throw new AppError('ALREADY_DRAWN', 'Rules cannot change after the draw.');
  }
  const removed = await ctx.repo.deleteRule(event.eventId, param(params, 'ruleId'));
  if (!removed) throw new AppError('NOT_FOUND', 'That rule does not exist.');
  return ok({ ok: true });
});

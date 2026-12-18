import { AppError } from '@sss/shared';
import { ok } from '../http';
import { userRoute } from '../route';
import { param, requireOrganizer } from '../services/access';
import { analyzeEvent, describeProblem } from '../services/drawPlan';

/** POST /events/:id/draw/check: can the draw work with the current rules? If not, why and how to fix. */
export const drawCheck = userRoute('drawCheck', async ({ ctx, user, params }) => {
  const { event } = await requireOrganizer(ctx, user, param(params, 'id'));
  if (event.status !== 'OPEN')
    throw new AppError('ALREADY_DRAWN', 'The draw has already happened.');
  const problem = describeProblem(await analyzeEvent(ctx, event.eventId));
  return ok(problem ? { ok: false, ...problem } : { ok: true });
});

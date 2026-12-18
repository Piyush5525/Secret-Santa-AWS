import { buildLoop, computeOrderBy } from '@sss/core';
import { AppError, type AssignmentRecord } from '@sss/shared';
import { ok } from '../http';
import { RepoConflict } from '../ports/repository';
import { userRoute } from '../route';
import { param, requireOrganizer } from '../services/access';
import { todayInIndia } from '../services/dates';
import { analyzeEvent, describeProblem } from '../services/drawPlan';
import { buildNotification } from '../services/notify';

/**
 * POST /events/:id/draw: puts everyone in one secret loop, sets the single order-by date and tells
 * each member their match is ready. Nothing in the response says who gives to whom.
 */
export const draw = userRoute('draw', async ({ ctx, user, params }) => {
  const { event } = await requireOrganizer(ctx, user, param(params, 'id'));
  if (event.status !== 'OPEN')
    throw new AppError('ALREADY_DRAWN', 'The draw has already happened.');

  const inputs = await analyzeEvent(ctx, event.eventId);
  if (inputs.members.some((m) => !m.profileDone)) {
    throw new AppError('PROFILE_INCOMPLETE', 'Everyone must finish their profile before the draw.');
  }
  const problem = describeProblem(inputs);
  if (problem) throw new AppError('DRAW_IMPOSSIBLE', problem.message, problem);

  const ids = inputs.members.map((m) => m.memberId);
  const loop = buildLoop(ids, inputs.rules, ctx.random);
  if (!loop.ok) throw new AppError('DRAW_IMPOSSIBLE', 'No valid draw exists with these rules.');
  if (loop.warning) ctx.log(`[draw] event=${event.eventId} warning: ${loop.warning}`);

  // One order-by date for everyone: gift day minus the slowest delivery in the whole loop.
  const where = new Map(
    await Promise.all(ids.map(async (id) => [id, (await ctx.repo.getPrivateInfo(id))!] as const)),
  );
  const { orderBy, tight } = computeOrderBy({
    giftDay: event.giftDay,
    today: todayInIndia(ctx.now()),
    pairs: [...loop.assignments].map(([giver, receiver]) => ({
      from: where.get(giver)!,
      to: where.get(receiver)!,
    })),
  });

  const assignments: AssignmentRecord[] = [...loop.assignments].map(([giverId, receiverId]) => ({
    giverId,
    receiverId,
    threadId: ctx.newId(),
  }));

  try {
    await ctx.repo.saveDraw({
      eventId: event.eventId,
      assignments,
      orderBy,
      drawDate: ctx.now().toISOString(),
    });
  } catch (err) {
    if (err instanceof RepoConflict && err.reason === 'ALREADY_DRAWN') {
      throw new AppError('ALREADY_DRAWN', 'The draw has already happened.');
    }
    ctx.log(
      `[error] draw save failed event=${event.eventId} ${err instanceof Error ? err.name : 'unknown'}`,
    );
    const hint =
      ctx.config.appEnv === 'local'
        ? ' In local mode you can undo it with POST /events/:id/draw/reset and try again.'
        : '';
    throw new AppError('INTERNAL_ERROR', `The draw could not be saved completely.${hint}`);
  }

  // "Your match is ready" for everyone. A failure here must not undo the draw.
  try {
    const notes = await Promise.all(ids.map((id) => buildNotification(ctx, id, 'MATCH_READY')));
    await Promise.all(notes.map((n) => ctx.repo.addNotification(n)));
  } catch (err) {
    ctx.log(
      `[error] draw notifications failed event=${event.eventId} ${err instanceof Error ? err.name : 'unknown'}`,
    );
  }

  return ok({ status: 'DRAWN', memberCount: ids.length, orderBy, tight });
});

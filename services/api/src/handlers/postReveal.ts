import { AppError } from '@sss/shared';
import { ok } from '../http';
import { RepoConflict } from '../ports/repository';
import { userRoute } from '../route';
import { isDrawn, param, requireOrganizer } from '../services/access';
import { buildNotification } from '../services/notify';
import { loadReveal } from '../services/reveal';

const alreadyRevealed = () =>
  new AppError('ALREADY_REVEALED', 'The Santas have already been revealed.');

/**
 * POST /events/:id/reveal (organizer): reveal day. Closes guessing, shows every member who their
 * Santa was (by nickname) and the leaderboard, and notifies every active member. Once only, and
 * only after the draw. The organizer picks the moment; gifts do not all have to be delivered.
 */
export const postReveal = userRoute('postReveal', async ({ ctx, user, params }) => {
  const { event, member } = await requireOrganizer(ctx, user, param(params, 'id'));
  if (!isDrawn(event)) {
    throw new AppError('NOT_DRAWN', 'Run the draw before revealing the Santas.');
  }
  if (event.revealedAt) throw alreadyRevealed();

  const members = await ctx.repo.listMembers(event.eventId);
  const notes = await Promise.all(
    members
      .filter((m) => m.status === 'ACTIVE')
      .map((m) => buildNotification(ctx, m.memberId, 'SANTA_REVEALED')),
  );
  const revealedAt = ctx.now().toISOString();
  try {
    await ctx.repo.revealEvent(event.eventId, revealedAt, notes);
  } catch (err) {
    if (err instanceof RepoConflict && err.reason === 'ALREADY_REVEALED') throw alreadyRevealed();
    throw err;
  }

  return ok(await loadReveal(ctx, { ...event, revealedAt }, member));
});

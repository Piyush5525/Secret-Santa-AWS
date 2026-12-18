import { ok } from '../http';
import { userRoute } from '../route';
import { param, requireMember } from '../services/access';
import { loadReveal } from '../services/reveal';

/**
 * GET /events/:id/reveal: the "Guess your Santa" game. Before the reveal: whether I can still
 * guess and whether I did. After it: my Santa's nickname, whether I guessed right, whether my
 * receiver guessed me, and the leaderboard of detectives (nicknames only).
 */
export const getReveal = userRoute('getReveal', async ({ ctx, user, params }) => {
  const { event, member } = await requireMember(ctx, user, param(params, 'id'));
  return ok(await loadReveal(ctx, event, member));
});

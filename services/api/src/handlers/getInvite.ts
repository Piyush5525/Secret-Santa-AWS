import { AppError } from '@sss/shared';
import { toInvitePreview } from '../dto/event';
import { ok } from '../http';
import { publicRoute } from '../route';
import { param } from '../services/access';

/** GET /invites/:code: just enough for the invite page (event name, budget, gift day). */
export const getInvite = publicRoute('getInvite', async ({ ctx, params }) => {
  const code = param(params, 'code').toUpperCase();
  const eventId = await ctx.repo.getEventIdByInvite(code);
  const event = eventId ? await ctx.repo.getEvent(eventId) : null;
  if (!event) throw new AppError('INVALID_INVITE', 'This invite link is not valid.');
  return ok(toInvitePreview(event));
});

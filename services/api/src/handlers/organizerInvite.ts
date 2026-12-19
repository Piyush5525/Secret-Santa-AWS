import { ok } from '../http';
import { userRoute } from '../route';
import { param, requireOrganizer } from '../services/access';

/** GET /events/:id/organizer/invite: the room code and the link the organizer can share. */
export const organizerInvite = userRoute('organizerInvite', async ({ ctx, user, params }) => {
  const { event } = await requireOrganizer(ctx, user, param(params, 'id'));
  return ok({
    inviteCode: event.inviteCode,
    inviteUrl: `${ctx.config.webOrigin}/?invite=${event.inviteCode}`,
  });
});

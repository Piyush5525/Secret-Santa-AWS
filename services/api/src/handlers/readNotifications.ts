import { ok } from '../http';
import { userRoute } from '../route';

/** POST /me/notifications/read: marks all my notifications as read. */
export const readNotifications = userRoute('readNotifications', async ({ ctx, user }) => {
  const links = await ctx.repo.listUserMemberships(user.userId);
  await Promise.all(links.map((link) => ctx.repo.markNotificationsRead(link.memberId)));
  return ok({ ok: true });
});

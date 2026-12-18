import { toNotificationDto } from '../dto/chat';
import { ok } from '../http';
import { userRoute } from '../route';

/**
 * GET /me/notifications: mine, across all my events, newest first. They are ordered by their exact
 * time here on the server, but only the day is sent out (see NotificationDto).
 */
export const listNotifications = userRoute('listNotifications', async ({ ctx, user }) => {
  const links = await ctx.repo.listUserMemberships(user.userId);
  const perEvent = await Promise.all(
    links.map(async (link) =>
      (await ctx.repo.listNotifications(link.memberId)).map((n) => ({ n, eventId: link.eventId })),
    ),
  );
  const newestFirst = perEvent.flat().sort((a, b) => b.n.at.localeCompare(a.n.at));
  return ok({
    notifications: newestFirst.slice(0, 100).map(({ n, eventId }) => toNotificationDto(n, eventId)),
  });
});

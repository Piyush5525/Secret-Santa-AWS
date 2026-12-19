import { toMyEventDto } from '../dto/event';
import { ok } from '../http';
import { userRoute } from '../route';

/** GET /me/events: the events I am in, with my role and nickname. */
export const getMyEvents = userRoute('getMyEvents', async ({ ctx, user }) => {
  // Remember the login email (server-side only) so playful reminder mails can reach this person.
  if ((await ctx.repo.getUserEmail(user.userId)) !== user.email) {
    await ctx.repo.setUserEmail(user.userId, user.email);
  }
  const links = await ctx.repo.listUserMemberships(user.userId);
  const rows = await Promise.all(
    links.map(async (link) => {
      const [event, member] = await Promise.all([
        ctx.repo.getEvent(link.eventId),
        ctx.repo.getMember(link.eventId, link.memberId),
      ]);
      return event && member && member.status === 'ACTIVE' ? toMyEventDto(event, member) : null;
    }),
  );
  return ok({ events: rows.filter((r) => r !== null) });
});

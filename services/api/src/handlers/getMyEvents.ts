import { toMyEventDto } from '../dto/event';
import { ok } from '../http';
import { userRoute } from '../route';

/** GET /me/events: the events I am in, with my role and nickname. */
export const getMyEvents = userRoute('getMyEvents', async ({ ctx, user }) => {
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

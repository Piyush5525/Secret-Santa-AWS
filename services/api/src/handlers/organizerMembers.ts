import { toOrganizerMemberDto } from '../dto/organizer';
import { ok } from '../http';
import { userRoute } from '../route';
import { param, requireOrganizer } from '../services/access';
import { loadRealNames } from '../services/names';

/** GET /events/:id/organizer/members: real names and profile status. No nicknames. */
export const organizerMembers = userRoute('organizerMembers', async ({ ctx, user, params }) => {
  const { event } = await requireOrganizer(ctx, user, param(params, 'id'));
  const members = await ctx.repo.listMembers(event.eventId);
  const names = await loadRealNames(ctx, members);
  const dtos = members
    .map((m) => toOrganizerMemberDto(m, names.get(m.memberId) ?? null))
    // Sorted by name (people without a profile last) so the order says nothing about nicknames.
    .sort((a, b) => (a.realName ?? '￿').localeCompare(b.realName ?? '￿'));
  return ok({ members: dtos });
});

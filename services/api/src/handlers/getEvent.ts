import { toEventDto } from '../dto/event';
import { ok } from '../http';
import { userRoute } from '../route';
import { param, requireMember } from '../services/access';

/** GET /events/:id: name, budget, gift day, order-by date, status and member count. */
export const getEvent = userRoute('getEvent', async ({ ctx, user, params }) => {
  const { event } = await requireMember(ctx, user, param(params, 'id'));
  const members = await ctx.repo.listMembers(event.eventId);
  return ok(toEventDto(event, members.filter((m) => m.status === 'ACTIVE').length));
});

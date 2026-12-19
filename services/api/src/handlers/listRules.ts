import { toRuleDto } from '../dto/organizer';
import { ok } from '../http';
import { userRoute } from '../route';
import { param, requireOrganizer } from '../services/access';
import { loadRealNames, NO_PROFILE_NAME } from '../services/names';

/** GET /events/:id/rules: the "must not be matched" rules, with real names (organizer only). */
export const listRules = userRoute('listRules', async ({ ctx, user, params }) => {
  const { event } = await requireOrganizer(ctx, user, param(params, 'id'));
  const [rules, members] = await Promise.all([
    ctx.repo.listRules(event.eventId),
    ctx.repo.listMembers(event.eventId),
  ]);
  const names = await loadRealNames(ctx, members);
  const nameOf = (id: string) => names.get(id) ?? NO_PROFILE_NAME;
  return ok({
    rules: rules.map((r) => toRuleDto(r, nameOf(r.fromMemberId), nameOf(r.toMemberId))),
  });
});

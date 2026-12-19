import { AppError, validateRuleInput } from '@sss/shared';
import { toRuleDto } from '../dto/organizer';
import { created } from '../http';
import { userRoute } from '../route';
import { param, requireOrganizer } from '../services/access';
import { loadRealNames, NO_PROFILE_NAME } from '../services/names';

export const MAX_RULES = 500;

/** POST /events/:id/rules: "A must not give to B" (or both ways). Only before the draw. */
export const addRule = userRoute('addRule', async ({ ctx, user, params, body }) => {
  const { event } = await requireOrganizer(ctx, user, param(params, 'id'));
  if (event.status !== 'OPEN') {
    throw new AppError('ALREADY_DRAWN', 'Rules cannot change after the draw.');
  }
  const input = validateRuleInput(body);

  const [members, existing] = await Promise.all([
    ctx.repo.listMembers(event.eventId),
    ctx.repo.listRules(event.eventId),
  ]);
  const active = new Map(members.filter((m) => m.status === 'ACTIVE').map((m) => [m.memberId, m]));
  if (!active.has(input.fromMemberId) || !active.has(input.toMemberId)) {
    throw new AppError('VALIDATION_ERROR', 'Both people must be members of this event.', {
      fields: { fromMemberId: 'Pick members of this event.' },
    });
  }
  if (existing.length >= MAX_RULES) {
    throw new AppError('VALIDATION_ERROR', 'Too many rules.');
  }
  const duplicate = existing.some(
    (r) =>
      (r.fromMemberId === input.fromMemberId && r.toMemberId === input.toMemberId) ||
      (r.twoWay && r.fromMemberId === input.toMemberId && r.toMemberId === input.fromMemberId),
  );
  if (duplicate) throw new AppError('VALIDATION_ERROR', 'That rule already exists.');

  const rule = { ruleId: ctx.newId(), eventId: event.eventId, ...input };
  await ctx.repo.addRule(rule);
  const names = await loadRealNames(ctx, members);
  return created(
    toRuleDto(
      rule,
      names.get(rule.fromMemberId) ?? NO_PROFILE_NAME,
      names.get(rule.toMemberId) ?? NO_PROFILE_NAME,
    ),
  );
});

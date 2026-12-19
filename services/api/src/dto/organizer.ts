import type {
  DrawFixDto,
  MemberRecord,
  OrganizerMemberDto,
  OrganizerStatsDto,
  RuleDto,
  RuleRecord,
} from '@sss/shared';
import type { DrawFix } from '@sss/core';

/** Organizer view of a member: real name and profile status only. No nickname, city or address. */
export function toOrganizerMemberDto(m: MemberRecord, realName: string | null): OrganizerMemberDto {
  return { memberId: m.memberId, realName, profileDone: m.profileDone, status: m.status };
}

export function toOrganizerStatsDto(s: OrganizerStatsDto): OrganizerStatsDto {
  return {
    joined: s.joined,
    profilesDone: s.profilesDone,
    notOrdered: s.notOrdered,
    placed: s.placed,
    shipped: s.shipped,
    delivered: s.delivered,
  };
}

export function toRuleDto(rule: RuleRecord, fromName: string, toName: string): RuleDto {
  return {
    ruleId: rule.ruleId,
    fromMemberId: rule.fromMemberId,
    toMemberId: rule.toMemberId,
    fromName,
    toName,
    twoWay: rule.twoWay,
  };
}

export function toDrawFixDto(fix: DrawFix): DrawFixDto {
  return {
    ruleId: fix.ruleId,
    description: fix.description,
    touches: fix.touches,
    makesFeasible: fix.makesFeasible,
  };
}

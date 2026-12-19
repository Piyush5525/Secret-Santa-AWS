import type {
  DrawFixDto,
  OrderRecord,
  OrganizerMatchDto,
  Product,
  MemberRecord,
  OrganizerMemberDto,
  OrganizerStatsDto,
  RuleDto,
  RuleRecord,
} from '@sss/shared';
import type { DrawFix } from '@sss/core';
import { dayOf } from './chat';
import { toReviewDto, toTracker } from './member';
import { toProductDto } from './product';
import { toReactionDto } from './member';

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

/** One "who gives to whom" row for the organizer, with the gift they chose and where it is. */
export function toOrganizerMatchDto(
  giverName: string,
  receiverName: string,
  order: OrderRecord | null,
  product: Product | null,
): OrganizerMatchDto {
  const dto: OrganizerMatchDto = { giverName, receiverName };
  if (order && product && order.status !== 'CANCELLED') {
    dto.order = {
      orderId: order.orderId,
      status: order.status,
      product: toProductDto(product),
      tracker: toTracker(order),
    };
    if (order.amazonUrl) dto.order.amazonUrl = order.amazonUrl;
    if (order.status === 'DELIVERED') dto.order.deliveredOn = dayOf(order.history.at(-1)?.at ?? order.createdAt);
    const reaction = toReactionDto(order);
    if (reaction) dto.order.reaction = reaction;
    const review = toReviewDto(order);
    if (review) dto.order.review = review;
  }
  return dto;
}

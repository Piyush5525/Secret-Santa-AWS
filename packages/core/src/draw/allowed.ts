import type { RuleLike } from '@sss/shared';

/** Map: giver id -> set of receiver ids that giver may be matched with. */
export type AllowedMap = Map<string, Set<string>>;

/** A rule as stored, with its id (the id is needed to suggest "remove this rule"). */
export interface DrawRule extends RuleLike {
  ruleId: string;
}

/**
 * 7.1 Allowed lists.
 * allowed(g) = every active member except g, minus anyone blocked by a rule
 * (from=g,to=r, or a twoWay rule in either direction). Rules naming non-members are ignored.
 */
export function buildAllowed(memberIds: readonly string[], rules: readonly RuleLike[]): AllowedMap {
  const active = new Set(memberIds);
  const blocked = new Set<string>();
  for (const rule of rules) {
    if (!active.has(rule.fromMemberId) || !active.has(rule.toMemberId)) continue;
    blocked.add(`${rule.fromMemberId}>${rule.toMemberId}`);
    if (rule.twoWay) blocked.add(`${rule.toMemberId}>${rule.fromMemberId}`);
  }
  const allowed: AllowedMap = new Map();
  for (const giver of memberIds) {
    const receivers = new Set<string>();
    for (const receiver of memberIds) {
      if (receiver !== giver && !blocked.has(`${giver}>${receiver}`)) receivers.add(receiver);
    }
    allowed.set(giver, receivers);
  }
  return allowed;
}

import { buildAllowed, type AllowedMap, type DrawRule } from './allowed';
import { isPerfect, maxMatching, type Matching } from './feasibility';

/** A set S of givers who, together, can reach fewer than |S| receivers (Hall's condition fails). */
export interface BlockingGroup {
  givers: string[];
  receivers: string[];
}

export interface DrawFix {
  ruleId: string;
  /** How many members of the blocking group would gain a new possible receiver. */
  touches: number;
  /** True if removing just this rule makes the whole draw feasible. */
  makesFeasible: boolean;
  description: string;
}

export type DrawAnalysis =
  | { ok: true; matching: Matching }
  | { ok: false; blockingGroup: BlockingGroup; message: string; fixes: DrawFix[] };

/**
 * 7.2 Koenig-style blocking group.
 * Take an unmatched giver and walk alternating paths: from a giver to every receiver it may
 * take (any edge), from a receiver to the giver it is matched with. In a maximum matching,
 * every receiver reached is matched (else the matching could be improved), so the reached
 * givers S and receivers N(S) satisfy |N(S)| = |S| - 1.
 */
export function findBlockingGroup(
  givers: readonly string[],
  allowed: AllowedMap,
  matching: Matching,
): BlockingGroup | null {
  const start = givers.find((g) => !matching.has(g));
  if (start === undefined) return null;

  const giverOfReceiver = new Map<string, string>();
  for (const [giver, receiver] of matching) giverOfReceiver.set(receiver, giver);

  const reachedGivers = new Set<string>([start]);
  const reachedReceivers = new Set<string>();
  const queue = [start];
  while (queue.length > 0) {
    const giver = queue.shift()!;
    for (const receiver of allowed.get(giver) ?? []) {
      if (reachedReceivers.has(receiver)) continue;
      reachedReceivers.add(receiver);
      const next = giverOfReceiver.get(receiver);
      if (next !== undefined && !reachedGivers.has(next)) {
        reachedGivers.add(next);
        queue.push(next);
      }
    }
  }
  return { givers: [...reachedGivers], receivers: [...reachedReceivers] };
}

/**
 * Up to 3 rules whose removal would let the blocking group reach someone new.
 * Candidates that make the whole draw feasible come first, then by how many group members they help.
 */
export function suggestFixes(
  memberIds: readonly string[],
  rules: readonly DrawRule[],
  group: BlockingGroup,
  nameOf: (memberId: string) => string,
): DrawFix[] {
  const inGroup = new Set(group.givers);
  const reachable = new Set(group.receivers);
  const fixes: DrawFix[] = [];

  for (const rule of rules) {
    const without = buildAllowed(
      memberIds,
      rules.filter((r) => r.ruleId !== rule.ruleId),
    );
    let touches = 0;
    for (const giver of inGroup) {
      const options = without.get(giver);
      if (options && [...options].some((r) => !reachable.has(r))) touches++;
    }
    if (touches === 0) continue;
    const makesFeasible = isPerfect(maxMatching(memberIds, without), memberIds.length);
    fixes.push({
      ruleId: rule.ruleId,
      touches,
      makesFeasible,
      description: describeRule(rule, nameOf),
    });
  }

  fixes.sort((a, b) => Number(b.makesFeasible) - Number(a.makesFeasible) || b.touches - a.touches);
  return fixes.slice(0, 3);
}

export function describeRule(rule: DrawRule, nameOf: (id: string) => string): string {
  const a = nameOf(rule.fromMemberId);
  const b = nameOf(rule.toMemberId);
  return rule.twoWay
    ? `Remove the rule: ${a} and ${b} must not be matched`
    : `Remove the rule: ${a} must not give to ${b}`;
}

/** "A, B and C" */
export function joinNames(names: readonly string[]): string {
  if (names.length <= 1) return names.join('');
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}

/**
 * Organizer-only message (real names allowed), e.g.
 * "Riya, Kabir and Meera can only give to each other. Remove one rule to fix it."
 */
export function describeBlockingGroup(
  group: BlockingGroup,
  nameOf: (memberId: string) => string,
): string {
  // Names are sorted so the message is stable, whatever order the search found them in.
  const stuck = group.givers.map(nameOf).sort();
  const inside = group.receivers.every((r) => group.givers.includes(r));
  const target = inside ? 'each other' : joinNames(group.receivers.map(nameOf).sort());
  return `${joinNames(stuck)} can only give to ${target}, so there are not enough people to go around. Remove one rule to fix it.`;
}

/** Is a draw possible? If not, say exactly why and how to fix it. */
export function analyzeDraw(
  memberIds: readonly string[],
  rules: readonly DrawRule[],
  nameOf: (memberId: string) => string,
): DrawAnalysis {
  const allowed = buildAllowed(memberIds, rules);
  const matching = maxMatching(memberIds, allowed);
  if (isPerfect(matching, memberIds.length)) return { ok: true, matching };

  const blockingGroup = findBlockingGroup(memberIds, allowed, matching)!;
  return {
    ok: false,
    blockingGroup,
    message: describeBlockingGroup(blockingGroup, nameOf),
    fixes: suggestFixes(memberIds, rules, blockingGroup, nameOf),
  };
}

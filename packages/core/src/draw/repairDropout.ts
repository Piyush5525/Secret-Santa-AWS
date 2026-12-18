import type { OrderStatus, Random, RuleLike } from '@sss/shared';
import { MIN_MEMBERS } from '@sss/shared';
import { randomInt, shuffle } from '../random';
import { buildAllowed, type AllowedMap } from './allowed';
import { cyclesOf, mergeCycles } from './buildLoop';
import { maxMatching, type Matching } from './feasibility';

export interface RepairInput {
  /** The member who left. */
  leaverId: string;
  /** Current giver -> receiver pairs for everyone, including the leaver. */
  assignments: ReadonlyMap<string, string>;
  /** Active members AFTER the leaver is gone. */
  activeMemberIds: readonly string[];
  rules: readonly RuleLike[];
  /** Status of the order each giver placed for their current receiver (absent = no order yet). */
  orders: ReadonlyMap<string, OrderStatus>;
  rng: Random;
}

export interface RepairSuccess {
  ok: true;
  /**
   * 1 = A takes B (one giver changes, one loop stays one loop)
   * 2 = three-way splice (three givers change, one loop stays one loop)
   * 3 = swap of two givers (only when both resulting loops have 3 or more people)
   * 4 = redraw of the givers with no shipped order
   * 'COVERED' = the leaver's gift for B already shipped, so B needs no new Santa.
   * No tier ever produces a 2-cycle (two people who give to each other).
   */
  tier: 1 | 2 | 3 | 4 | 'COVERED';
  /** Final giver -> receiver pairs for all active members. */
  assignments: Matching;
  /** Pairs that are new. The API creates a fresh threadId for each. */
  changes: Array<{ giverId: string; receiverId: string }>;
  /** Givers to tell "your match changed": exactly the givers whose receiver changed. */
  notifyGivers: string[];
  /**
   * Givers freed from giving (they get one notice: "Your match left the event, no gift needed
   * from you"). They have no entry in `assignments`. Only used by the 'COVERED' case.
   */
  freedGivers: string[];
  /** Givers whose current order must become CANCELLED (never one that is SHIPPED/DELIVERED). */
  cancelOrdersOfGivers: string[];
  /** Receivers to tell "Your gift is being re-sent" (nothing more). */
  resendNoticeTo: string[];
}

export type RepairResult = RepairSuccess | { ok: false; code: 'REPAIR_REQUIRES_REDRAW' };

const REDRAW: RepairResult = { ok: false, code: 'REPAIR_REQUIRES_REDRAW' };

/** How many random cut points tier 2 tries before giving up. */
export const MAX_SPLICE_TRIES = 2000;

export function isLockedStatus(status: OrderStatus | undefined): boolean {
  return status === 'SHIPPED' || status === 'DELIVERED';
}

function hasLiveOrder(status: OrderStatus | undefined): boolean {
  return status !== undefined && status !== 'CANCELLED' && !isLockedStatus(status);
}

/**
 * 7.5 Dropout repair. X leaves after the draw; A gave to X and B received from X.
 * With X gone, the loop is a path B -> ... -> A through everyone else. The tiers, in order:
 *
 *   1. Direct: A -> B, if allowed. One giver changes and the path closes into one loop.
 *   2. Three-way splice: cut the path into B..C, D..E, F..A and rejoin them as
 *      C -> F, A -> D, E -> B. Still ONE loop. Three givers change (C, A, E); C and E must have
 *      no shipped order. Random cut points are tried, up to MAX_SPLICE_TRIES.
 *   3. Two-giver swap: A -> D and C -> B. This splits the path into two loops, so it is only used
 *      when BOTH loops have 3 or more people (never a pair giving to each other).
 *   4. Redraw only the givers whose orders have not shipped; shipped pairs stay fixed.
 *
 * Otherwise REPAIR_REQUIRES_REDRAW. Shipped or delivered orders are never cancelled or moved, and
 * only givers whose receiver changed are reported (and so notified). A is exempt from the
 * "no shipped order" check: A's order was for the leaver, so A gets a new receiver in every tier.
 */
export function repairDropout(input: RepairInput): RepairResult {
  const { leaverId: x, assignments, activeMemberIds: active, rules, orders, rng } = input;
  if (active.length < MIN_MEMBERS) return REDRAW;

  const b = assignments.get(x);
  const a = [...assignments].find(([, receiver]) => receiver === x)?.[0];
  if (a === undefined || b === undefined) return REDRAW;

  const allowed = buildAllowed(active, rules);
  const base = new Map<string, string>();
  for (const [giver, receiver] of assignments) {
    if (giver !== x && receiver !== x) base.set(giver, receiver);
  }

  // The leaver's gift for B already shipped (or arrived): B is covered and must not get a second
  // gift. A is freed from giving; A's own unshipped order for the leaver is cancelled as usual.
  if (isLockedStatus(orders.get(x))) {
    return {
      ok: true,
      tier: 'COVERED',
      assignments: base,
      changes: [],
      notifyGivers: [],
      freedGivers: [a],
      cancelOrdersOfGivers: hasLiveOrder(orders.get(a)) ? [a] : [],
      resendNoticeTo: [],
    };
  }

  const done = (tier: 1 | 2 | 3, next: Matching, changed: string[]) =>
    success(tier, next, changed, x, b, assignments, orders);
  const locked = (giver: string) => isLockedStatus(orders.get(giver));

  const path = pathFrom(b, base);
  if (path.at(-1) === a) {
    const n = path.length;

    // 1. Direct. (With only 2 people on the path, A -> B would be a pair giving to each other.)
    if (n >= 3 && allowed.get(a)!.has(b)) {
      return done(1, new Map(base).set(a, b), [a]);
    }

    // 2. Three-way splice, one loop stays one loop.
    for (const [i, j] of cutPoints(n, rng)) {
      const c = path[i]!;
      const d = path[i + 1]!;
      const e = path[j]!;
      const f = path[j + 1]!;
      if (locked(c) || locked(e)) continue;
      if (!allowed.get(c)!.has(f) || !allowed.get(a)!.has(d) || !allowed.get(e)!.has(b)) continue;
      return done(2, new Map(base).set(c, f).set(a, d).set(e, b), [c, a, e]);
    }

    // 3. Two-giver swap: two loops, each with at least 3 people.
    for (const i of shuffle(range(2, n - 4), rng)) {
      const c = path[i]!;
      const d = path[i + 1]!;
      if (locked(c) || !allowed.get(a)!.has(d) || !allowed.get(c)!.has(b)) continue;
      return done(3, new Map(base).set(a, d).set(c, b), [a, c]);
    }
  }

  // 4. Redraw the part that has not shipped.
  return redrawUnshipped(input, base, allowed, b);
}

/** Follows the pairs from `start` until they run out. For the repair this is B -> ... -> A. */
function pathFrom(start: string, base: ReadonlyMap<string, string>): string[] {
  const path = [start];
  const seen = new Set(path);
  let cur = base.get(start);
  while (cur !== undefined && !seen.has(cur)) {
    path.push(cur);
    seen.add(cur);
    cur = base.get(cur);
  }
  return path;
}

const range = (from: number, to: number): number[] =>
  Array.from({ length: Math.max(0, to - from + 1) }, (_, k) => from + k);

/**
 * Cut points (i, j) with 0 <= i < j <= n-2 for a path of n people: the segments are
 * path[0..i], path[i+1..j] and path[j+1..n-1]. Every pair is tried in random order when there are
 * few; with many, random pairs are drawn up to MAX_SPLICE_TRIES.
 */
function cutPoints(n: number, rng: Random): Array<[number, number]> {
  if (n < 3) return [];
  const total = ((n - 1) * (n - 2)) / 2;
  if (total <= MAX_SPLICE_TRIES) {
    const all: Array<[number, number]> = [];
    for (let i = 0; i <= n - 3; i++) for (let j = i + 1; j <= n - 2; j++) all.push([i, j]);
    return shuffle(all, rng);
  }
  const picks: Array<[number, number]> = [];
  for (let t = 0; t < MAX_SPLICE_TRIES; t++) {
    const i = randomInt(rng, n - 2); // 0 .. n-3
    const j = i + 1 + randomInt(rng, n - 2 - i); // i+1 .. n-2
    picks.push([i, j]);
  }
  return picks;
}

/** Tier 4. Never returns a pair who give to each other: if one is unavoidable, a full redraw is needed. */
function redrawUnshipped(
  input: RepairInput,
  base: Map<string, string>,
  allowed: AllowedMap,
  b: string,
): RepairResult {
  const { leaverId: x, assignments, activeMemberIds: active, orders, rng } = input;

  const fixed = new Map<string, string>();
  for (const [giver, receiver] of base) {
    if (isLockedStatus(orders.get(giver))) fixed.set(giver, receiver);
  }
  const fixedReceivers = new Set(fixed.values());
  const freeGivers = active.filter((g) => !fixed.has(g));
  const freeReceivers = new Set(active.filter((r) => !fixedReceivers.has(r)));

  const restricted: AllowedMap = new Map();
  for (const g of freeGivers) {
    restricted.set(g, new Set([...allowed.get(g)!].filter((r) => freeReceivers.has(r))));
  }

  let best: Matching | null = null;
  let bestScore: [number, number] = [Infinity, Infinity]; // [pairs giving to each other, loops]
  for (let i = 0; i < 25; i++) {
    const free = maxMatching(freeGivers, restricted, rng);
    if (free.size < freeGivers.length) return REDRAW; // no valid redraw exists
    const full = new Map([...fixed, ...free]);
    mergeCycles(full, allowed, rng, new Set(fixed.keys()));
    const cycles = cyclesOf(full);
    const score: [number, number] = [cycles.filter((c) => c.length === 2).length, cycles.length];
    if (score[0] < bestScore[0] || (score[0] === bestScore[0] && score[1] < bestScore[1])) {
      best = full;
      bestScore = score;
    }
    if (score[0] === 0 && score[1] === 1) break;
  }
  if (!best || bestScore[0] > 0) return REDRAW;

  const changed = active.filter((g) => base.get(g) !== best!.get(g));
  return success(4, best, changed, x, b, assignments, orders);
}

function success(
  tier: 1 | 2 | 3 | 4,
  next: Matching,
  changedGivers: string[],
  leaver: string,
  leaverReceiver: string,
  before: ReadonlyMap<string, string>,
  orders: ReadonlyMap<string, OrderStatus>,
): RepairSuccess {
  // Only givers whose receiver really changed are reported, so only they are notified.
  const changes = changedGivers
    .filter((g) => next.get(g) !== before.get(g))
    .map((g) => ({ giverId: g, receiverId: next.get(g)! }));
  const cancel = changes.map((c) => c.giverId).filter((g) => hasLiveOrder(orders.get(g)));
  // The leaver's own order for B is cancelled unless it already shipped.
  const leaverHadLiveOrder = hasLiveOrder(orders.get(leaver));
  if (leaverHadLiveOrder) cancel.push(leaver);
  return {
    ok: true,
    tier,
    assignments: next,
    changes,
    notifyGivers: changes.map((c) => c.giverId),
    freedGivers: [],
    cancelOrdersOfGivers: cancel,
    resendNoticeTo: leaverHadLiveOrder ? [leaverReceiver] : [],
  };
}

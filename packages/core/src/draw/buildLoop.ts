import type { Random, RuleLike } from '@sss/shared';
import { randomInt, shuffle } from '../random';
import { buildAllowed, type AllowedMap } from './allowed';
import { isPerfect, maxMatching, type Matching } from './feasibility';

export const MAX_STEPS_PER_ATTEMPT = 200_000;
export const MAX_ATTEMPTS = 30;
const FALLBACK_MATCHINGS = 25;

export interface LoopResult {
  ok: true;
  /** giver id -> receiver id */
  assignments: Matching;
  /** The cycles formed by the assignments. A single entry means one big loop. */
  cycles: string[][];
  singleLoop: boolean;
  /** Set only when a 2-cycle (A gives to B and B gives to A) could not be avoided. */
  warning?: string;
}

export type LoopOutcome = LoopResult | { ok: false };

/** Splits an assignment map (a permutation) into its cycles. */
export function cyclesOf(assignments: ReadonlyMap<string, string>): string[][] {
  const seen = new Set<string>();
  const cycles: string[][] = [];
  for (const start of assignments.keys()) {
    if (seen.has(start)) continue;
    const cycle: string[] = [];
    let cur: string | undefined = start;
    while (cur !== undefined && !seen.has(cur)) {
      seen.add(cur);
      cycle.push(cur);
      cur = assignments.get(cur);
    }
    cycles.push(cycle);
  }
  return cycles;
}

/**
 * 7.3 Randomized backtracking for ONE cycle through every member using allowed edges.
 * Always tries next the candidate with the fewest remaining options (Warnsdorff-style),
 * ties broken at random. Gives up after `maxSteps` steps.
 */
function findSingleCycle(
  ids: readonly string[],
  allowed: AllowedMap,
  rng: Random,
  maxSteps: number,
): string[] | null {
  const n = ids.length;
  const start = ids[randomInt(rng, n)]!;
  const path = [start];
  const visited = new Set([start]);
  let steps = 0;
  let aborted = false;

  const freeOptions = (id: string): number => {
    let count = 0;
    for (const r of allowed.get(id) ?? []) if (!visited.has(r)) count++;
    return count;
  };

  const extend = (): boolean => {
    if (++steps > maxSteps) {
      aborted = true;
      return false;
    }
    const current = path[path.length - 1]!;
    if (path.length === n) return allowed.get(current)!.has(start); // close the loop
    const candidates = shuffle(
      [...allowed.get(current)!].filter((r) => !visited.has(r)),
      rng,
    )
      .map((id) => ({ id, options: freeOptions(id) }))
      .sort((a, b) => a.options - b.options); // stable sort keeps the random tie order
    for (const { id } of candidates) {
      path.push(id);
      visited.add(id);
      if (extend()) return true;
      path.pop();
      visited.delete(id);
      if (aborted) return false;
    }
    return false;
  };

  return extend() ? path : null;
}

/**
 * Joins cycles by swapping two givers' receivers (a->x, c->y becomes a->y, c->x) whenever both
 * new pairs are allowed. Small cycles (2-cycles first) are merged first. Givers in `locked` keep
 * their receiver. Mutates `match`.
 */
export function mergeCycles(
  match: Matching,
  allowed: AllowedMap,
  rng: Random,
  locked: ReadonlySet<string> = new Set(),
): void {
  for (;;) {
    const cycles = cyclesOf(match).sort((a, b) => a.length - b.length);
    if (cycles.length <= 1) return;
    let merged = false;
    search: for (const c1 of cycles) {
      for (const c2 of shuffle(cycles, rng)) {
        if (c2 === c1) continue;
        for (const a of c1) {
          if (locked.has(a)) continue;
          for (const c of c2) {
            if (locked.has(c)) continue;
            const x = match.get(a)!;
            const y = match.get(c)!;
            if (allowed.get(a)!.has(y) && allowed.get(c)!.has(x)) {
              match.set(a, y);
              match.set(c, x);
              merged = true;
              break search;
            }
          }
        }
      }
    }
    if (!merged) return;
  }
}

function countTwoCycles(cycles: string[][]): number {
  return cycles.filter((c) => c.length === 2).length;
}

/**
 * Builds the secret loop. Returns `{ ok: false }` when no valid assignment exists at all.
 * 1. Try to find one single cycle (up to MAX_ATTEMPTS attempts).
 * 2. Otherwise take random perfect matchings, merge their cycles, and keep the best one
 *    (fewest 2-cycles, then fewest cycles). A 2-cycle is only returned, with a `warning`,
 *    when nothing better exists.
 */
export function buildLoop(
  memberIds: readonly string[],
  rules: readonly RuleLike[],
  rng: Random,
): LoopOutcome {
  const n = memberIds.length;
  if (n < 2) return { ok: false };
  const allowed = buildAllowed(memberIds, rules);
  if (!isPerfect(maxMatching(memberIds, allowed), n)) return { ok: false };

  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
    const cycle = findSingleCycle(memberIds, allowed, rng, MAX_STEPS_PER_ATTEMPT);
    if (cycle) {
      const assignments: Matching = new Map();
      cycle.forEach((giver, i) => assignments.set(giver, cycle[(i + 1) % n]!));
      // A "loop" of 2 people is a 2-cycle; only reachable when n = 2.
      return finish(assignments, n);
    }
  }

  let best: Matching | null = null;
  let bestScore = [Infinity, Infinity];
  for (let i = 0; i < FALLBACK_MATCHINGS; i++) {
    const match = maxMatching(memberIds, allowed, rng);
    mergeCycles(match, allowed, rng);
    const cycles = cyclesOf(match);
    const score = [countTwoCycles(cycles), cycles.length];
    if (score[0]! < bestScore[0]! || (score[0] === bestScore[0] && score[1]! < bestScore[1]!)) {
      best = match;
      bestScore = score;
    }
    if (score[0] === 0 && score[1] === 1) break;
  }
  return finish(best!, n);
}

function finish(assignments: Matching, n: number): LoopResult {
  const cycles = cyclesOf(assignments);
  const result: LoopResult = {
    ok: true,
    assignments,
    cycles,
    singleLoop: cycles.length === 1,
  };
  if (cycles.some((c) => c.length === 2)) {
    result.warning =
      n >= 3
        ? 'Could not avoid a pair who give to each other; no other valid draw exists.'
        : 'Only two members: they give to each other.';
  }
  return result;
}

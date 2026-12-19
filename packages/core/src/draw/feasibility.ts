import type { Random } from '@sss/shared';
import { shuffle } from '../random';
import type { AllowedMap } from './allowed';

/** giver id -> receiver id */
export type Matching = Map<string, string>;

/**
 * 7.2 Maximum bipartite matching (Kuhn's augmenting-path algorithm; groups are under 100 people).
 * Givers are on the left, receivers on the right, edges are the allowed pairs.
 * With an `rng`, givers and options are shuffled so the result is a random maximum matching.
 */
export function maxMatching(
  givers: readonly string[],
  allowed: AllowedMap,
  rng?: Random,
): Matching {
  const giverOfReceiver = new Map<string, string>();
  const order = rng ? shuffle(givers, rng) : [...givers];

  const augment = (giver: string, seen: Set<string>): boolean => {
    const all = [...(allowed.get(giver) ?? [])];
    const options = rng ? shuffle(all, rng) : all;
    for (const receiver of options) {
      if (seen.has(receiver)) continue;
      seen.add(receiver);
      const current = giverOfReceiver.get(receiver);
      // Free receiver, or its current giver can be moved to someone else.
      if (current === undefined || augment(current, seen)) {
        giverOfReceiver.set(receiver, giver);
        return true;
      }
    }
    return false;
  };

  for (const giver of order) augment(giver, new Set());

  const matching: Matching = new Map();
  for (const [receiver, giver] of giverOfReceiver) matching.set(giver, receiver);
  return matching;
}

/** The draw is feasible when every giver can be matched to a distinct receiver. */
export function isPerfect(matching: Matching, memberCount: number): boolean {
  return matching.size === memberCount;
}

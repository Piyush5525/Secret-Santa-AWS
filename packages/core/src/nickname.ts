import { NICKNAME_ADJECTIVES, NICKNAME_NOUNS, type Random } from '@sss/shared';
import { randomInt } from './random';

/**
 * A festive nickname like "Snowy Reindeer", unique among `taken` (nicknames already used in the event).
 * Picks at random; if the random picks keep colliding it chooses from what is left, so it
 * always terminates. If all 1,600 combinations are taken it adds a number ("Snowy Reindeer 2").
 */
export function generateNickname(taken: ReadonlySet<string>, rng: Random): string {
  for (let i = 0; i < 50; i++) {
    const name = `${NICKNAME_ADJECTIVES[randomInt(rng, NICKNAME_ADJECTIVES.length)]} ${NICKNAME_NOUNS[randomInt(rng, NICKNAME_NOUNS.length)]}`;
    if (!taken.has(name)) return name;
  }
  const remaining: string[] = [];
  for (const adj of NICKNAME_ADJECTIVES) {
    for (const noun of NICKNAME_NOUNS) {
      const name = `${adj} ${noun}`;
      if (!taken.has(name)) remaining.push(name);
    }
  }
  if (remaining.length > 0) return remaining[randomInt(rng, remaining.length)]!;
  let suffix = 2;
  const base = `${NICKNAME_ADJECTIVES[0]} ${NICKNAME_NOUNS[0]}`;
  while (taken.has(`${base} ${suffix}`)) suffix++;
  return `${base} ${suffix}`;
}

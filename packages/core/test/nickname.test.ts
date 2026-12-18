import { describe, expect, it } from 'vitest';
import { NICKNAME_ADJECTIVES, NICKNAME_NOUNS } from '@sss/shared';
import { generateNickname, mulberry32 } from '../src';

describe('nickname generator', () => {
  it('gives unique names in an event of 100', () => {
    const taken = new Set<string>();
    const rng = mulberry32(100);
    for (let i = 0; i < 100; i++) taken.add(generateNickname(taken, rng));
    expect(taken.size).toBe(100);
  });

  it('uses "Adjective Noun" from the fixed lists', () => {
    const name = generateNickname(new Set(), mulberry32(1));
    const adjective = NICKNAME_ADJECTIVES.find((a) => name.startsWith(`${a} `));
    expect(adjective).toBeDefined();
    expect(NICKNAME_NOUNS as readonly string[]).toContain(name.slice(adjective!.length + 1));
  });

  it('still finds the last free name when almost everything is taken', () => {
    const taken = new Set<string>();
    for (const a of NICKNAME_ADJECTIVES) for (const n of NICKNAME_NOUNS) taken.add(`${a} ${n}`);
    const last = `${NICKNAME_ADJECTIVES[39]} ${NICKNAME_NOUNS[39]}`;
    taken.delete(last);
    expect(generateNickname(taken, mulberry32(3))).toBe(last);
  });

  it('adds a number when all 1,600 names are used', () => {
    const taken = new Set<string>();
    for (const a of NICKNAME_ADJECTIVES) for (const n of NICKNAME_NOUNS) taken.add(`${a} ${n}`);
    const first = generateNickname(taken, mulberry32(1));
    expect(first).toMatch(/ 2$/);
    taken.add(first);
    expect(generateNickname(taken, mulberry32(1))).toMatch(/ 3$/);
  });
});

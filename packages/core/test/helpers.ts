import { expect } from 'vitest';
import type { RuleLike } from '@sss/shared';
import { buildAllowed, cyclesOf } from '../src';

export const ids = (n: number): string[] => Array.from({ length: n }, (_, i) => `m${i}`);

export const rule = (from: string, to: string, twoWay = false, ruleId = `${from}-${to}`) => ({
  ruleId,
  fromMemberId: from,
  toMemberId: to,
  twoWay,
});

/** Everyone gives once, gets once, nobody gets themselves, every pair is allowed by the rules. */
export function expectValidAssignments(
  members: readonly string[],
  assignments: ReadonlyMap<string, string>,
  rules: readonly RuleLike[],
): void {
  const allowed = buildAllowed(members, rules);
  expect([...assignments.keys()].sort()).toEqual([...members].sort());
  expect([...assignments.values()].sort()).toEqual([...members].sort());
  for (const [giver, receiver] of assignments) {
    expect(giver).not.toBe(receiver);
    expect(allowed.get(giver)!.has(receiver)).toBe(true);
  }
}

export function expectSingleLoop(
  members: readonly string[],
  assignments: ReadonlyMap<string, string>,
  rules: readonly RuleLike[],
): void {
  expectValidAssignments(members, assignments, rules);
  expect(cyclesOf(assignments)).toHaveLength(1);
}

export function expectNoTwoCycles(assignments: ReadonlyMap<string, string>): void {
  for (const [giver, receiver] of assignments) {
    expect(assignments.get(receiver)).not.toBe(giver);
  }
}

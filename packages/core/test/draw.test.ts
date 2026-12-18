import { describe, expect, it } from 'vitest';
import {
  analyzeDraw,
  buildAllowed,
  buildLoop,
  cyclesOf,
  describeRule,
  findBlockingGroup,
  isPerfect,
  joinNames,
  maxMatching,
  mergeCycles,
  mulberry32,
  shuffle,
} from '../src';
import { expectNoTwoCycles, expectSingleLoop, expectValidAssignments, ids, rule } from './helpers';

const nameOf = (id: string) => id.toUpperCase();

describe('random helpers', () => {
  it('mulberry32 is deterministic and in [0, 1)', () => {
    const a = mulberry32(42);
    const b = mulberry32(42);
    for (let i = 0; i < 100; i++) {
      const x = a();
      expect(x).toBe(b());
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x).toBeLessThan(1);
    }
  });

  it('shuffle returns a permutation and does not mutate the input', () => {
    const input = ids(20);
    const copy = [...input];
    const out = shuffle(input, mulberry32(1));
    expect(input).toEqual(copy);
    expect([...out].sort()).toEqual([...input].sort());
  });
});

describe('7.1 allowed lists', () => {
  it('excludes self, one-way rules and two-way rules in both directions', () => {
    const m = ids(4);
    const allowed = buildAllowed(m, [rule('m0', 'm1'), rule('m2', 'm3', true)]);
    expect([...allowed.get('m0')!]).toEqual(['m2', 'm3']);
    expect(allowed.get('m1')!.has('m0')).toBe(true); // one-way only blocks m0 -> m1
    expect(allowed.get('m2')!.has('m3')).toBe(false);
    expect(allowed.get('m3')!.has('m2')).toBe(false);
  });

  it('ignores rules that name people who are not active members', () => {
    const allowed = buildAllowed(ids(3), [rule('m0', 'ghost'), rule('ghost', 'm1', true)]);
    expect(allowed.get('m0')!.size).toBe(2);
    expect(allowed.get('m1')!.size).toBe(2);
  });
});

describe('7.3 buildLoop with no rules', () => {
  for (const n of [3, 4, 7, 20, 60]) {
    it(`${n} members form one single cycle`, () => {
      for (const seed of [1, 2, 3]) {
        const members = ids(n);
        const result = buildLoop(members, [], mulberry32(seed));
        expect(result.ok).toBe(true);
        if (!result.ok) return;
        expectSingleLoop(members, result.assignments, []);
        expect(result.singleLoop).toBe(true);
        expect(result.warning).toBeUndefined();
        expect(result.cycles).toHaveLength(1);
        expect(result.cycles[0]).toHaveLength(n);
        if (n >= 3) expectNoTwoCycles(result.assignments);
      }
    });
  }

  it('is deterministic for the same seed and differs between seeds', () => {
    const members = ids(10);
    const a = buildLoop(members, [], mulberry32(5));
    const b = buildLoop(members, [], mulberry32(5));
    const c = buildLoop(members, [], mulberry32(6));
    if (!a.ok || !b.ok || !c.ok) throw new Error('expected ok');
    expect([...a.assignments]).toEqual([...b.assignments]);
    expect([...a.assignments]).not.toEqual([...c.assignments]);
  });

  it('returns ok:false for fewer than 2 members', () => {
    expect(buildLoop(['m0'], [], mulberry32(1)).ok).toBe(false);
    expect(buildLoop([], [], mulberry32(1)).ok).toBe(false);
  });

  it('two members give to each other, with a warning', () => {
    const result = buildLoop(ids(2), [], mulberry32(1));
    expect(result.ok && result.warning).toMatch(/two members/i);
  });
});

describe('7.3 buildLoop with rules', () => {
  it('couples rules on 10 members still give a valid single loop', () => {
    const members = ids(10);
    const rules = [0, 2, 4, 6, 8].map((i) => rule(`m${i}`, `m${i + 1}`, true));
    for (const seed of [1, 2, 3, 4, 5]) {
      const result = buildLoop(members, rules, mulberry32(seed));
      expect(result.ok).toBe(true);
      if (!result.ok) return;
      expectSingleLoop(members, result.assignments, rules);
      expectNoTwoCycles(result.assignments);
    }
  });

  it('falls back to several cycles when one big loop is impossible', () => {
    // Two groups that may not give across: m0-m2 and m3-m5.
    const members = ids(6);
    const rules = [];
    for (const a of ['m0', 'm1', 'm2']) {
      for (const b of ['m3', 'm4', 'm5']) rules.push(rule(a, b, true));
    }
    const result = buildLoop(members, rules, mulberry32(9));
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expectValidAssignments(members, result.assignments, rules);
    expect(result.singleLoop).toBe(false);
    expect(result.cycles.map((c) => c.length).sort()).toEqual([3, 3]);
    expect(result.warning).toBeUndefined();
  });

  it('returns a 2-cycle with a warning only when nothing else exists', () => {
    // Pairs m0-m1 and m2-m3 can only give to each other.
    const members = ids(4);
    const rules = [];
    for (const a of ['m0', 'm1']) {
      for (const b of ['m2', 'm3']) rules.push(rule(a, b, true));
    }
    const result = buildLoop(members, rules, mulberry32(3));
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.cycles.every((c) => c.length === 2)).toBe(true);
    expect(result.warning).toMatch(/no other valid draw/i);
  });

  it('returns ok:false when no perfect matching exists', () => {
    const members = ids(3);
    const rules = [rule('m0', 'm1'), rule('m0', 'm2')]; // m0 can give to nobody
    expect(buildLoop(members, rules, mulberry32(1)).ok).toBe(false);
  });
});

describe('mergeCycles', () => {
  const four = ids(4);
  const allowed = buildAllowed(four, []);

  it('joins two 2-cycles into one 4-cycle', () => {
    const match = new Map([
      ['m0', 'm1'],
      ['m1', 'm0'],
      ['m2', 'm3'],
      ['m3', 'm2'],
    ]);
    mergeCycles(match, allowed, mulberry32(1));
    expect(cyclesOf(match)).toHaveLength(1);
    expectValidAssignments(four, match, []);
  });

  it('never changes locked givers', () => {
    const match = new Map([
      ['m0', 'm1'],
      ['m1', 'm0'],
      ['m2', 'm3'],
      ['m3', 'm2'],
    ]);
    mergeCycles(match, allowed, mulberry32(1), new Set(four));
    expect(cyclesOf(match)).toHaveLength(2);
  });

  it('leaves cycles alone when a merge would use a blocked pair', () => {
    const rules = [rule('m0', 'm2'), rule('m0', 'm3'), rule('m1', 'm2'), rule('m1', 'm3')];
    const blocked = buildAllowed(four, rules);
    const match = new Map([
      ['m0', 'm1'],
      ['m1', 'm0'],
      ['m2', 'm3'],
      ['m3', 'm2'],
    ]);
    mergeCycles(match, blocked, mulberry32(1));
    expect(cyclesOf(match)).toHaveLength(2);
  });
});

describe('7.2 feasibility and blocking group', () => {
  // 6 members. m0, m1, m2 may only give to m3 or m4 (they cannot give to each other or to m5).
  const members = ids(6);
  const rules = [
    rule('m0', 'm1', true),
    rule('m0', 'm2', true),
    rule('m1', 'm2', true),
    rule('m0', 'm5'),
    rule('m1', 'm5'),
    rule('m2', 'm5'),
    rule('m3', 'm4', false, 'irrelevant'), // does not help the stuck group
  ];

  it('finds a perfect matching when feasible', () => {
    const allowed = buildAllowed(members, []);
    const matching = maxMatching(members, allowed, mulberry32(1));
    expect(isPerfect(matching, 6)).toBe(true);
    expect(findBlockingGroup(members, allowed, matching)).toBeNull();
  });

  it('explains an impossible draw with the exact blocking group', () => {
    const analysis = analyzeDraw(members, rules, nameOf);
    expect(analysis.ok).toBe(false);
    if (analysis.ok) return;
    const { givers, receivers } = analysis.blockingGroup;
    expect(givers.sort()).toEqual(['m0', 'm1', 'm2']);
    expect(receivers.sort()).toEqual(['m3', 'm4']);
    expect(receivers.length).toBeLessThan(givers.length);
    expect(analysis.message).toBe(
      'M0, M1 and M2 can only give to M3 and M4, so there are not enough people to go around. Remove one rule to fix it.',
    );
  });

  it('suggests at most 3 fixes, best first, and applying one makes the draw feasible', () => {
    const analysis = analyzeDraw(members, rules, nameOf);
    if (analysis.ok) throw new Error('expected an impossible draw');
    expect(analysis.fixes.length).toBeGreaterThanOrEqual(1);
    expect(analysis.fixes.length).toBeLessThanOrEqual(3);
    expect(analysis.fixes.map((f) => f.ruleId)).not.toContain('irrelevant');
    expect(analysis.fixes[0]!.makesFeasible).toBe(true);

    for (const fix of analysis.fixes.filter((f) => f.makesFeasible)) {
      const after = analyzeDraw(
        members,
        rules.filter((r) => r.ruleId !== fix.ruleId),
        nameOf,
      );
      expect(after.ok).toBe(true);
    }
  });

  it('applying the first suggested fix makes the draw feasible, or leaves a different group', () => {
    const before = analyzeDraw(members, rules, nameOf);
    if (before.ok) throw new Error('expected an impossible draw');
    const first = before.fixes[0]!;
    const after = analyzeDraw(
      members,
      rules.filter((r) => r.ruleId !== first.ruleId),
      nameOf,
    );
    if (!after.ok) {
      const key = (g: { givers: string[]; receivers: string[] }) =>
        JSON.stringify([[...g.givers].sort(), [...g.receivers].sort()]);
      expect(key(after.blockingGroup)).not.toBe(key(before.blockingGroup));
    } else {
      expect(first.makesFeasible).toBe(true);
    }
    // Here the first fix is flagged as making it feasible, so it must really be feasible.
    expect(first.makesFeasible).toBe(true);
    expect(after.ok).toBe(true);
  });

  it('names exactly the members of the returned blocking group in the message', () => {
    const analysis = analyzeDraw(members, rules, nameOf);
    if (analysis.ok) throw new Error('expected an impossible draw');
    const named = analysis.blockingGroup.givers.map(nameOf).sort();
    for (const name of named) expect(analysis.message).toContain(name);
    for (const m of members.filter((x) => !analysis.blockingGroup.givers.includes(x))) {
      const subject = analysis.message.split(' can only give to ')[0]!;
      expect(subject).not.toContain(nameOf(m));
    }
  });

  it('says "each other" when the group can only reach itself', () => {
    // m0 may only give to m1, m1 only to m0, m2 to m0 or m1: three givers, two receivers.
    const four = ids(4);
    const stuck = [
      rule('m0', 'm2'),
      rule('m0', 'm3'),
      rule('m1', 'm2'),
      rule('m1', 'm3'),
      rule('m2', 'm3'),
    ];
    const analysis = analyzeDraw(four, stuck, nameOf);
    if (analysis.ok) throw new Error('expected an impossible draw');
    expect(analysis.message).toBe(
      'M0, M1 and M2 can only give to each other, so there are not enough people to go around. Remove one rule to fix it.',
    );
  });

  it('ranks fixes that touch more group members higher when none fixes everything', () => {
    // m0..m3 may only give to m4. Rules inside the group are two-way (each helps 2 members),
    // rules towards m5 are one-way (each helps 1 member). Removing any single rule is not enough.
    const six = ids(6);
    const blocked = [];
    const group = ['m0', 'm1', 'm2', 'm3'];
    for (let i = 0; i < group.length; i++) {
      for (let j = i + 1; j < group.length; j++) blocked.push(rule(group[i]!, group[j]!, true));
      blocked.push(rule(group[i]!, 'm5'));
    }
    const analysis = analyzeDraw(six, blocked, nameOf);
    if (analysis.ok) throw new Error('expected an impossible draw');
    expect(analysis.fixes).toHaveLength(3);
    expect(analysis.fixes.every((f) => !f.makesFeasible)).toBe(true);
    const touches = analysis.fixes.map((f) => f.touches);
    expect(touches[0]).toBe(2); // the two-way rule between the two stuck givers
    expect(touches).toEqual([...touches].sort((a, b) => b - a));
    expect(analysis.fixes[0]!.description).toContain('must not be matched');
  });

  it('describes rules and joins names', () => {
    expect(describeRule(rule('m0', 'm1'), nameOf)).toBe('Remove the rule: M0 must not give to M1');
    expect(describeRule(rule('m0', 'm1', true), nameOf)).toBe(
      'Remove the rule: M0 and M1 must not be matched',
    );
    expect(joinNames([])).toBe('');
    expect(joinNames(['A'])).toBe('A');
    expect(joinNames(['A', 'B'])).toBe('A and B');
    expect(joinNames(['A', 'B', 'C'])).toBe('A, B and C');
  });
});

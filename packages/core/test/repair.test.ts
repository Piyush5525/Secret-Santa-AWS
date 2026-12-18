import { describe, expect, it } from 'vitest';
import type { OrderStatus } from '@sss/shared';
import {
  cyclesOf,
  isLockedStatus,
  mulberry32,
  repairDropout,
  type RepairInput,
  type RepairSuccess,
} from '../src';
import { expectNoTwoCycles, expectSingleLoop, expectValidAssignments, ids, rule } from './helpers';

// Loop m0 -> m1 -> m2 -> m3 -> m4 -> m5 -> m0. X = m2 leaves, so A = m1 and B = m3.
// With X gone the loop is a path B..A = m3 -> m4 -> m5 -> m0 -> m1.
const members = ids(6);
const loop = new Map(members.map((m, i) => [m, members[(i + 1) % 6]!] as [string, string]));
const active = members.filter((m) => m !== 'm2');

function input(overrides: Partial<RepairInput> = {}): RepairInput {
  return {
    leaverId: 'm2',
    assignments: loop,
    activeMemberIds: active,
    rules: [],
    orders: new Map(),
    rng: mulberry32(7),
    ...overrides,
  };
}

const orders = (o: Record<string, OrderStatus>) => new Map(Object.entries(o));

function ok(r: ReturnType<typeof repairDropout>): RepairSuccess {
  if (!r.ok) throw new Error('expected the repair to succeed');
  return r;
}

const loopSizes = (a: ReadonlyMap<string, string>) =>
  cyclesOf(a)
    .map((c) => c.length)
    .sort((x, y) => x - y);

describe('7.5 dropout repair: tier 1 (direct)', () => {
  it('A takes B, only A is notified, and the loop stays one loop', () => {
    const r = ok(repairDropout(input()));
    expect(r.tier).toBe(1);
    expect(r.changes).toEqual([{ giverId: 'm1', receiverId: 'm3' }]);
    expect(r.notifyGivers).toEqual(['m1']);
    expect(r.cancelOrdersOfGivers).toEqual([]);
    expect(r.resendNoticeTo).toEqual([]);
    expectSingleLoop(active, r.assignments, []);
  });
});

describe('7.5 dropout repair: tier 2 (three-way splice keeps ONE loop)', () => {
  // A = m1 may not take B = m3, so tier 1 is blocked.
  const rules = [rule('m1', 'm3')];

  it('re-joins the path as C->F, A->D, E->B: three givers change and it is still one loop', () => {
    for (let seed = 1; seed <= 30; seed++) {
      const r = ok(repairDropout(input({ rules, rng: mulberry32(seed) })));
      expect(r.tier, `seed ${seed}`).toBe(2);
      expectSingleLoop(active, r.assignments, rules); // never two loops
      expectNoTwoCycles(r.assignments);
      expect(r.changes).toHaveLength(3);
      expect(r.changes.map((c) => c.giverId)).toContain('m1'); // A always gets a new person
      expect([...r.notifyGivers].sort()).toEqual(r.changes.map((c) => c.giverId).sort());
      // everybody else keeps exactly the same receiver
      const changed = new Set(r.changes.map((c) => c.giverId));
      for (const [g, rcv] of r.assignments) if (!changed.has(g)) expect(loop.get(g)).toBe(rcv);
    }
  });

  it('is deterministic for a given seed, and different seeds can choose different cut points', () => {
    const same = (seed: number) =>
      JSON.stringify([...ok(repairDropout(input({ rules, rng: mulberry32(seed) }))).assignments]);
    expect(same(5)).toBe(same(5));
    const variety = new Set(Array.from({ length: 30 }, (_, s) => same(s + 1)));
    expect(variety.size).toBeGreaterThan(1);
  });

  it('never moves a giver whose order has shipped', () => {
    // m4 and m0 have shipped, so the only cut points left are C = m3, E = m5.
    const shipped = orders({ m4: 'SHIPPED', m0: 'DELIVERED' });
    for (let seed = 1; seed <= 10; seed++) {
      const r = ok(repairDropout(input({ rules, orders: shipped, rng: mulberry32(seed) })));
      expect(r.tier).toBe(2);
      expect(r.changes.map((c) => c.giverId).sort()).toEqual(['m1', 'm3', 'm5']);
      expect(r.assignments.get('m4')).toBe('m5');
      expect(r.assignments.get('m0')).toBe('m1');
      expectSingleLoop(active, r.assignments, rules);
    }
  });

  it('respects every rule on all three new pairs', () => {
    const many = [rule('m1', 'm3'), rule('m3', 'm0'), rule('m5', 'm3', true)];
    for (let seed = 1; seed <= 30; seed++) {
      const r = repairDropout(input({ rules: many, rng: mulberry32(seed) }));
      if (r.ok) expectValidAssignments(active, r.assignments, many);
    }
  });
});

describe('7.5 dropout repair: tier 3 (two-giver swap, only into loops of 3 or more)', () => {
  // 8 members in a loop; m3 leaves, so A = m2, B = m4 and the path is m4 m5 m6 m7 m0 m1 m2.
  const eight = ids(8);
  const loop8 = new Map(eight.map((m, i) => [m, eight[(i + 1) % 8]!] as [string, string]));
  const active8 = eight.filter((m) => m !== 'm3');
  // A (m2) may only give to m7, and B (m4) may only be given to by m6. That blocks tier 1 and
  // leaves no valid three-way splice, but m2 -> m7 with m6 -> m4 works as a swap.
  const rules8 = [
    ...['m0', 'm1', 'm4', 'm5', 'm6'].map((to) => rule('m2', to)),
    ...['m0', 'm1', 'm5', 'm7'].map((from) => rule(from, 'm4')),
    rule('m2', 'm4'),
  ].filter((r, i, all) => all.findIndex((x) => x.ruleId === r.ruleId) === i);

  const run = (extra: Partial<RepairInput> = {}) =>
    repairDropout({
      leaverId: 'm3',
      assignments: loop8,
      activeMemberIds: active8,
      rules: rules8,
      orders: new Map(),
      rng: mulberry32(3),
      ...extra,
    });

  it('splits into two loops of 3 and 4 when nothing keeps one loop', () => {
    const r = ok(run());
    expect(r.tier).toBe(3);
    expect(loopSizes(r.assignments)).toEqual([3, 4]);
    expectNoTwoCycles(r.assignments);
    expectValidAssignments(active8, r.assignments, rules8);
    expect(r.changes.map((c) => c.giverId).sort()).toEqual(['m2', 'm6']);
    expect(r.notifyGivers.sort()).toEqual(['m2', 'm6']);
  });

  it('is not used when the swapped giver has shipped', () => {
    const r = run({ orders: orders({ m6: 'SHIPPED' }) });
    if (r.ok) expect(r.tier).not.toBe(3);
  });

  it('is never used when the path has fewer than 6 people (a loop of 2 would appear)', () => {
    // 5 on the path: only a 2+3 split exists, which would create a pair giving to each other.
    const blocked = [rule('m1', 'm3'), rule('m4', 'm3'), rule('m5', 'm3')];
    for (let seed = 1; seed <= 20; seed++) {
      const r = repairDropout(
        input({
          rules: blocked,
          orders: orders({ m3: 'SHIPPED', m4: 'SHIPPED', m5: 'SHIPPED' }),
          rng: mulberry32(seed),
        }),
      );
      if (r.ok) {
        expect(r.tier).not.toBe(3);
        expectNoTwoCycles(r.assignments);
      }
    }
  });
});

describe('7.5 dropout repair: tier 4 (redraw what has not shipped)', () => {
  // Two separate loops: (X -> B -> A -> X) and (P -> Q -> R -> P). When X leaves, B and A form a
  // path of only 2 people, so closing it (A -> B) would make a pair give to each other.
  const two = new Map([
    ['x', 'b'],
    ['b', 'a'],
    ['a', 'x'],
    ['p', 'q'],
    ['q', 'r'],
    ['r', 'p'],
  ]);
  const activeTwo = ['a', 'b', 'p', 'q', 'r'];
  const runTwo = (extra: Partial<RepairInput> = {}) =>
    repairDropout({
      leaverId: 'x',
      assignments: two,
      activeMemberIds: activeTwo,
      rules: [],
      orders: new Map(),
      rng: mulberry32(11),
      ...extra,
    });

  it('redraws when only that works, with no pair giving to each other', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const r = ok(runTwo({ rng: mulberry32(seed) }));
      expect(r.tier).toBe(4);
      expectValidAssignments(activeTwo, r.assignments, []);
      expectNoTwoCycles(r.assignments);
      for (const size of loopSizes(r.assignments)) expect(size).toBeGreaterThanOrEqual(3);
      // only givers whose receiver changed are reported
      const reported = new Set(r.changes.map((c) => c.giverId));
      for (const g of activeTwo) {
        const before = g === 'a' ? undefined : two.get(g);
        expect(reported.has(g), g).toBe(before !== r.assignments.get(g));
      }
      expect([...r.notifyGivers].sort()).toEqual([...reported].sort());
    }
  });

  it('keeps shipped pairs fixed', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const r = ok(
        runTwo({ orders: orders({ p: 'SHIPPED', q: 'DELIVERED' }), rng: mulberry32(seed) }),
      );
      expect(r.assignments.get('p')).toBe('q');
      expect(r.assignments.get('q')).toBe('r');
      expect(r.cancelOrdersOfGivers).not.toContain('p');
      expect(r.cancelOrdersOfGivers).not.toContain('q');
      expect(r.notifyGivers).not.toContain('p');
      expect(r.notifyGivers).not.toContain('q');
      expectNoTwoCycles(r.assignments);
    }
  });

  it('asks for a full redraw when shipped pairs make every repair impossible', () => {
    // m1 may not take m3, and the only giver who may give to m3 (m0) has already shipped.
    const rules = [rule('m1', 'm3'), rule('m4', 'm3'), rule('m5', 'm3')];
    expect(repairDropout(input({ rules, orders: orders({ m0: 'SHIPPED' }) }))).toEqual({
      ok: false,
      code: 'REPAIR_REQUIRES_REDRAW',
    });
  });

  it('asks for a redraw rather than return a pair who give to each other', () => {
    // The only people left to place are two, and each may only give to the other.
    const a = ['a', 'b', 'p', 'q', 'r'];
    const rules = [
      rule('a', 'p'),
      rule('a', 'q'),
      rule('a', 'r'),
      rule('b', 'p'),
      rule('b', 'q'),
      rule('b', 'r'),
      rule('p', 'a'),
      rule('q', 'a'),
      rule('r', 'a'),
    ];
    const r = repairDropout({
      leaverId: 'x',
      assignments: two,
      activeMemberIds: a,
      rules,
      orders: new Map(),
      rng: mulberry32(1),
    });
    if (r.ok) expectNoTwoCycles(r.assignments);
    else expect(r.code).toBe('REPAIR_REQUIRES_REDRAW');
  });
});

describe('7.5 dropout repair: edge cases and orders', () => {
  it('asks for a redraw when fewer than 3 members remain', () => {
    const small = new Map([
      ['m0', 'm1'],
      ['m1', 'm2'],
      ['m2', 'm0'],
    ]);
    const r = repairDropout({
      leaverId: 'm1',
      assignments: small,
      activeMemberIds: ['m0', 'm2'],
      rules: [],
      orders: new Map(),
      rng: mulberry32(1),
    });
    expect(r).toEqual({ ok: false, code: 'REPAIR_REQUIRES_REDRAW' });
  });

  it('asks for a redraw when the leaver is not in the draw', () => {
    expect(repairDropout(input({ leaverId: 'stranger' }))).toEqual({
      ok: false,
      code: 'REPAIR_REQUIRES_REDRAW',
    });
  });

  describe('orders', () => {
    it('cancels unshipped orders of re-pointed givers and of the leaver, and tells B to expect a re-send', () => {
      const r = ok(
        repairDropout(input({ orders: orders({ m1: 'PLACED', m2: 'PACKED', m4: 'PLACED' }) })),
      );
      expect(r.cancelOrdersOfGivers.sort()).toEqual(['m1', 'm2']); // m4 was not touched
      expect(r.resendNoticeTo).toEqual(['m3']);
    });

    it('cancels the order of every giver whose receiver changed (tier 2), but never a shipped one', () => {
      const rules = [rule('m1', 'm3')];
      const live = orders({
        m1: 'PLACED',
        m2: 'PLACED',
        m3: 'PLACED',
        m4: 'SHIPPED',
        m5: 'PLACED',
        m0: 'SHIPPED',
      });
      const r = ok(repairDropout(input({ rules, orders: live })));
      expect(r.tier).toBe(2);
      for (const g of r.cancelOrdersOfGivers) expect(live.get(g)).not.toMatch(/SHIPPED|DELIVERED/);
      const changed = r.changes.map((c) => c.giverId);
      expect([...r.cancelOrdersOfGivers].sort()).toEqual([...changed, 'm2'].sort()); // the leaver's too
    });

    it('never cancels an order that already shipped or was delivered', () => {
      // A (m1) already shipped to the leaver, but the leaver (m2) had not shipped yet.
      const r = ok(repairDropout(input({ orders: orders({ m1: 'SHIPPED', m2: 'PLACED' }) })));
      expect(r.changes).toEqual([{ giverId: 'm1', receiverId: 'm3' }]);
      expect(r.cancelOrdersOfGivers).toEqual(['m2']);
      expect(r.resendNoticeTo).toEqual(['m3']);
    });

    for (const status of ['SHIPPED', 'DELIVERED'] as const) {
      describe(`leaver's gift for B is already ${status}`, () => {
        it('gives B no second Santa: A is freed, nobody else is told anything', () => {
          const r = ok(repairDropout(input({ orders: orders({ m2: status }) })));
          expect(r.tier).toBe('COVERED');
          expect(r.changes).toEqual([]);
          expect(r.notifyGivers).toEqual([]);
          expect(r.freedGivers).toEqual(['m1']);
          expect(r.resendNoticeTo).toEqual([]);
          expect(r.cancelOrdersOfGivers).toEqual([]);
          expect(r.assignments.has('m1')).toBe(false);
          expect(r.assignments.has('m2')).toBe(false);
          expect([...r.assignments.values()]).not.toContain('m2');
          for (const g of ['m0', 'm3', 'm4', 'm5']) expect(r.assignments.get(g)).toBe(loop.get(g));
          expect([...r.assignments.values()]).not.toContain('m3');
        });

        it("cancels A's unshipped order for the leaver, as usual", () => {
          const r = ok(repairDropout(input({ orders: orders({ m2: status, m1: 'PACKED' }) })));
          expect(r.cancelOrdersOfGivers).toEqual(['m1']);
          expect(r.freedGivers).toEqual(['m1']);
          expect(r.notifyGivers).toEqual([]);
        });

        it("leaves A's own shipped order alone", () => {
          const r = ok(repairDropout(input({ orders: orders({ m2: status, m1: 'SHIPPED' }) })));
          expect(r.cancelOrdersOfGivers).toEqual([]);
          expect(r.freedGivers).toEqual(['m1']);
        });
      });
    }

    it('ignores orders that are already cancelled', () => {
      const r = ok(repairDropout(input({ orders: orders({ m1: 'CANCELLED', m2: 'CANCELLED' }) })));
      expect(r.cancelOrdersOfGivers).toEqual([]);
      expect(r.resendNoticeTo).toEqual([]);
    });

    it('isLockedStatus is true only for SHIPPED and DELIVERED', () => {
      expect(isLockedStatus('SHIPPED')).toBe(true);
      expect(isLockedStatus('DELIVERED')).toBe(true);
      for (const s of ['PLACED', 'PACKED', 'CANCELLED'] as const)
        expect(isLockedStatus(s)).toBe(false);
      expect(isLockedStatus(undefined)).toBe(false);
    });
  });

  it('stays one loop after several dropouts in a row', () => {
    let assignments = new Map(loop);
    let current = [...members];
    for (const leaver of ['m2', 'm4']) {
      const next = current.filter((m) => m !== leaver);
      const r = ok(
        repairDropout({
          leaverId: leaver,
          assignments,
          activeMemberIds: next,
          rules: [rule('m1', 'm3')],
          orders: new Map(),
          rng: mulberry32(11),
        }),
      );
      expectValidAssignments(next, r.assignments, [rule('m1', 'm3')]);
      expect(cyclesOf(r.assignments)).toHaveLength(1);
      assignments = r.assignments;
      current = next;
    }
  });
});

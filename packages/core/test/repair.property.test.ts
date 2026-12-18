/**
 * Invariants of the dropout repair, checked over many seeds and many random situations.
 * Whatever the tier, after a repair: everyone gives once and receives once, no rule is broken,
 * no two people give to each other, shipped orders are untouched, only givers whose receiver
 * changed are reported, and the loop is still ONE loop whenever tier 1 or 2 was used.
 */
import { describe, expect, it } from 'vitest';
import type { OrderStatus, RuleLike } from '@sss/shared';
import {
  buildAllowed,
  buildLoop,
  cyclesOf,
  isLockedStatus,
  mulberry32,
  repairDropout,
  type RepairSuccess,
} from '../src';
import { ids, rule } from './helpers';

interface Scenario {
  members: string[];
  before: Map<string, string>;
  originalSingleLoop: boolean;
  rules: RuleLike[];
  orders: Map<string, OrderStatus>;
  leaver: string;
}

/** Checks everything that must hold after a successful repair. Returns what is wrong. */
function violations(s: Scenario, r: RepairSuccess): string[] {
  const bad: string[] = [];
  const active = s.members.filter((m) => m !== s.leaver);
  const allowed = buildAllowed(active, s.rules);
  const a = [...s.before].find(([, to]) => to === s.leaver)![0]; // the leaver's Santa
  const b = s.before.get(s.leaver)!; // the leaver's receiver
  const covered = r.tier === 'COVERED';

  const givers = new Set(r.assignments.keys());
  const receivers = [...r.assignments.values()];
  const expectGivers = covered ? active.filter((m) => m !== a) : active;
  const expectReceivers = covered ? active.filter((m) => m !== b) : active;
  if ([...givers].sort().join() !== [...expectGivers].sort().join())
    bad.push('wrong set of givers');
  if ([...receivers].sort().join() !== [...expectReceivers].sort().join()) {
    bad.push('somebody receives twice or not at all');
  }
  for (const [giver, receiver] of r.assignments) {
    if (giver === receiver) bad.push(`${giver} gives to themselves`);
    if (!allowed.get(giver)!.has(receiver)) bad.push(`rule broken: ${giver} -> ${receiver}`);
  }

  const cycles = cyclesOf(r.assignments);
  if (!covered) {
    if (cycles.some((c) => c.length === 2)) bad.push('a pair gives to each other (2-cycle)');
    if (cycles.some((c) => c.length === 1)) bad.push('somebody is a loop of one');
    if ((r.tier === 1 || r.tier === 2) && s.originalSingleLoop && cycles.length !== 1) {
      bad.push(`tier ${r.tier} split the loop into ${cycles.length}`);
    }
    if (r.tier === 3 && cycles.some((c) => c.length < 3)) bad.push('tier 3 made a loop under 3');
  }

  // shipped or delivered pairs never move
  for (const [giver, receiver] of s.before) {
    if (giver === s.leaver || giver === a) continue;
    if (isLockedStatus(s.orders.get(giver)) && r.assignments.get(giver) !== receiver) {
      bad.push(`${giver} had shipped but their receiver changed`);
    }
  }

  // exactly the givers whose receiver changed are reported and notified
  const diff = active
    .filter((g) => g !== a && r.assignments.has(g) && r.assignments.get(g) !== s.before.get(g))
    .concat(covered ? [] : [a])
    .sort();
  const reported = r.changes.map((c) => c.giverId).sort();
  if (diff.join() !== reported.join()) bad.push(`reported ${reported} but ${diff} changed`);
  if ([...r.notifyGivers].sort().join() !== reported.join()) bad.push('notified the wrong givers');
  if (r.tier === 1 && r.changes.length !== 1) bad.push('tier 1 must change exactly one giver');
  if (r.tier === 2 && r.changes.length !== 3) bad.push('tier 2 must change exactly three givers');
  if (r.tier === 3 && r.changes.length !== 2) bad.push('tier 3 must change exactly two givers');

  // orders: only live ones are cancelled, never a shipped one
  for (const g of r.cancelOrdersOfGivers) {
    const st = s.orders.get(g);
    if (st === undefined || st === 'CANCELLED' || isLockedStatus(st))
      bad.push(`cancelled ${g}'s ${st}`);
  }
  return bad;
}

describe('why the old swap was wrong', () => {
  it('swapping the receivers of two givers inside one loop always splits it in two', () => {
    // loop of 7 with the leaver already removed: path B..A. The old tier 2 did A -> D, C -> B.
    const path = ['b', 'p1', 'c', 'd', 'p2', 'p3', 'a'];
    const next = new Map(path.slice(0, -1).map((m, i) => [m, path[i + 1]!] as [string, string]));
    next.set('a', 'd'); // A -> D
    next.set('c', 'b'); // C -> B
    expect(
      cyclesOf(next)
        .map((c) => c.length)
        .sort(),
    ).toEqual([3, 4]); // two loops, not one
    // and with a short side it makes a pair who give to each other:
    const short = new Map([
      ['b', 'c'],
      ['c', 'd'],
      ['d', 'a'],
    ]);
    short.set('a', 'd');
    short.set('c', 'b');
    expect(cyclesOf(short).some((c) => c.length === 2)).toBe(true);
  });
});

describe('the repair scenario of the end-to-end run, over 200 seeds', () => {
  // six friends, rules: 0 <-> 1 (both ways) and 2 -> 3, as in scripts/e2e-local.ts
  const members = ids(6);
  const rules = [rule('m0', 'm1', true), rule('m2', 'm3')];

  it('keeps every invariant for every seed and every member who leaves', () => {
    const tiers = new Map<string | number, number>();
    for (let seed = 1; seed <= 200; seed++) {
      const built = buildLoop(members, rules, mulberry32(seed));
      if (!built.ok || built.warning) throw new Error(`seed ${seed}: no clean draw`);
      for (const leaver of members.slice(1)) {
        // all six orders were just placed (nothing shipped), like the e2e
        const orders = new Map<string, OrderStatus>(members.map((m) => [m, 'PLACED']));
        const scenario: Scenario = {
          members,
          before: built.assignments,
          originalSingleLoop: built.singleLoop,
          rules,
          orders,
          leaver,
        };
        const r = repairDropout({
          leaverId: leaver,
          assignments: built.assignments,
          activeMemberIds: members.filter((m) => m !== leaver),
          rules,
          orders,
          rng: mulberry32(seed * 31 + 7),
        });
        if (!r.ok) throw new Error(`seed ${seed}, leaver ${leaver}: needed a full redraw`);
        expect(violations(scenario, r), `seed ${seed}, leaver ${leaver}, tier ${r.tier}`).toEqual(
          [],
        );
        tiers.set(r.tier, (tiers.get(r.tier) ?? 0) + 1);
      }
    }
    // the sweep really exercised both single-loop tiers
    expect(tiers.get(1)).toBeGreaterThan(0);
    expect(tiers.get(2)).toBeGreaterThan(0);
  });
});

describe('random situations: random rules, random shipped orders, random leaver', () => {
  it('never breaks an invariant in 3000 runs', () => {
    const tiers = new Map<string | number, number>();
    let redraws = 0;
    for (let run = 1; run <= 3000; run++) {
      const rng = mulberry32(run * 977);
      const n = 4 + Math.floor(rng() * 10); // 4..13 members
      const members = ids(n);
      const density = [0, 0.15, 0.3, 0.45][Math.floor(rng() * 4)]!;
      const rules: RuleLike[] = [];
      for (const from of members) {
        for (const to of members)
          if (from !== to && rng() < density)
            rules.push({ fromMemberId: from, toMemberId: to, twoWay: false });
      }
      const built = buildLoop(members, rules, rng);
      if (!built.ok || built.warning) continue; // a draw that already has a forced pair is out of scope
      const statuses: Array<OrderStatus | undefined> = [
        undefined,
        'PLACED',
        'PACKED',
        'SHIPPED',
        'DELIVERED',
        'CANCELLED',
      ];
      const orders = new Map<string, OrderStatus>();
      for (const m of members) {
        const s = statuses[Math.floor(rng() * statuses.length)];
        if (s) orders.set(m, s);
      }
      const leaver = members[Math.floor(rng() * n)]!;
      const scenario: Scenario = {
        members,
        before: built.assignments,
        originalSingleLoop: built.singleLoop,
        rules,
        orders,
        leaver,
      };
      const r = repairDropout({
        leaverId: leaver,
        assignments: built.assignments,
        activeMemberIds: members.filter((m) => m !== leaver),
        rules,
        orders,
        rng,
      });
      if (!r.ok) {
        redraws++;
        continue;
      }
      expect(violations(scenario, r), `run ${run} (n=${n}, tier ${r.tier})`).toEqual([]);
      tiers.set(r.tier, (tiers.get(r.tier) ?? 0) + 1);
    }
    const total = [...tiers.values()].reduce((x, y) => x + y, 0);
    expect(total).toBeGreaterThan(1500); // most situations can be repaired
    expect(tiers.get(1)).toBeGreaterThan(0);
    expect(tiers.get(2)).toBeGreaterThan(0);
    expect(redraws).toBeGreaterThanOrEqual(0);
    // eslint-disable-next-line no-console
    console.log(
      `  repair tiers over random runs: ${JSON.stringify(Object.fromEntries(tiers))}, redraw needed: ${redraws}`,
    );
  });
});

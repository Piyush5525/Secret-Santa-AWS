/**
 * Section 2 of the spec as tests. One six-person event (six cities, two rules) goes through every
 * phase: before the draw, after it, with orders and chats, with gifts shipped and delivered, and
 * after someone leaves. In each phase every member-facing endpoint is called as every member, and
 * every response is searched for other people's private details.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  checkMemberResponse,
  checkOrganizerResponse,
  exactTimesIn,
  GIVER_HINT_KEYS,
  keysIn,
  leaksOf,
  nicknamesIn,
  type Person,
  type Recorded,
} from '../../../scripts/lib/privacyScan';
import { runFulfilmentSimulator } from '../src/jobs';
import { createTestApi, type TestApi, type TestUser } from './harness';

const N = 6;

let api: TestApi;
let eventId: string;
let users: TestUser[];
let people: Person[];
let organizer: TestUser;

interface Visit extends Recorded {
  allowedNicknames: string[];
  ownData?: boolean;
  skipCities?: boolean;
  skipKeys?: boolean;
  receiver?: Person; // the person the viewer gifts, when known
  giver?: Person; // the viewer's Santa, when known
  /** GET reveal after the reveal: who really sent the viewer's gift (or their assigned Santa). */
  santa?: Person;
}

const phases: Record<string, Visit[]> = {};
const organizerVisits: Array<{ phase: string; rec: Recorded }> = [];
let opsRaw = '';
let draw: { status: number; raw: string };
let orderIds: string[] = [];
let leaver: Person;
let detective: Person;

const personOf = (u: TestUser) => people[users.indexOf(u)]!;

/** Who gives to whom right now, read through the API as each member. */
async function relationsNow(viewers: TestUser[]) {
  const receiverOf = new Map<Person, Person>();
  const giverOf = new Map<Person, Person>();
  const gives = await api.whoGivesToWhom(eventId, viewers);
  for (const u of viewers) {
    const to = gives.get(u.nickname!);
    const receiver = people.find((p) => p.nickname === to);
    if (receiver) {
      receiverOf.set(personOf(u), receiver);
      giverOf.set(receiver, personOf(u));
    }
  }
  return { receiverOf, giverOf };
}

/**
 * Calls every member-facing endpoint as each viewer and records the raw responses.
 * `detectives`: after the "Guess your Santa" reveal, the nicknames on the leaderboard (each viewer
 * may then also see their own Santa's nickname in GET reveal). Null before the reveal.
 */
async function sweep(
  phase: string,
  viewers: TestUser[],
  includeOutsider = false,
  detectives: string[] | null = null,
) {
  const { receiverOf, giverOf } = await relationsNow(viewers);
  const out: Visit[] = [];
  const everyNick = people.map((p) => p.nickname);
  const e = `/events/${eventId}`;

  const visit = async (
    v: TestUser | null,
    who: Person,
    where: string,
    path: string,
    extra: Partial<Visit> = {},
  ) => {
    const res = await api.call('GET', path, v ? { token: v.token } : {});
    out.push({
      viewer: who,
      where,
      raw: res.raw,
      allowedNicknames: [],
      receiver: receiverOf.get(who),
      giver: giverOf.get(who),
      ...extra,
    });
  };

  for (const u of viewers) {
    const me = personOf(u);
    const mine = receiverOf.get(me);
    await visit(u, me, 'GET /constants', '/constants', { skipCities: true, skipKeys: true });
    await visit(u, me, 'GET /catalog', '/catalog');
    await visit(u, me, 'GET /me/events', '/me/events');
    await visit(u, me, 'GET /events/:id', e);
    await visit(u, me, 'GET me/profile', `${e}/me/profile`, { ownData: true });
    await visit(u, me, 'GET me/match', `${e}/me/match`, {
      allowedNicknames: mine ? [mine.nickname] : [],
    });
    await visit(u, me, 'GET me/catalog', `${e}/me/catalog`);
    await visit(u, me, 'GET me/suggestions', `${e}/me/suggestions`);
    await visit(u, me, 'GET me/incoming', `${e}/me/incoming`);
    // After the reveal my Santa is whoever sent the gift I got (a shipped gift stays mine even if
    // a leave re-pointed the loop), or else my assigned Santa.
    const gift = await api.repo.getOrderByReceiver(eventId, me.memberId);
    const santaId = gift && gift.status !== 'CANCELLED' ? gift.giverId : giverOf.get(me)?.memberId;
    const mySanta = detectives ? people.find((p) => p.memberId === santaId) : undefined;
    await visit(u, me, 'GET reveal', `${e}/reveal`, {
      allowedNicknames: detectives ? [...detectives, ...(mySanta ? [mySanta.nickname] : [])] : [],
      ...(mySanta ? { santa: mySanta } : {}),
    });
    await visit(u, me, 'GET to-my-receiver', `${e}/threads/to-my-receiver/messages`);
    await visit(u, me, 'GET to-my-santa', `${e}/threads/to-my-santa/messages`);
    await visit(u, me, 'GET event chat', `${e}/threads/event/messages`, {
      allowedNicknames: everyNick,
    });
    await visit(u, me, 'GET /me/notifications', '/me/notifications');
  }
  if (includeOutsider) {
    const stranger = await api.login();
    const nobody: Person = {
      ...people[0]!,
      label: 'outsider',
      email: stranger.email,
      userId: 'none',
      memberId: 'none',
      nickname: 'none',
      realName: 'none',
      city: 'none',
      address: 'none',
      phone: 'none',
      pincode: 'none',
    };
    for (const [where, path] of [
      ['GET /events/:id', e],
      ['GET me/profile', `${e}/me/profile`],
      ['GET me/match', `${e}/me/match`],
      ['GET me/incoming', `${e}/me/incoming`],
      ['GET reveal', `${e}/reveal`],
      ['GET event chat', `${e}/threads/event/messages`],
      ['GET organizer/members', `${e}/organizer/members`],
    ] as const) {
      const res = await api.call('GET', path, { token: stranger.token });
      expect(res.status, `${where} for a non-member`).toBe(403);
      out.push({
        viewer: nobody,
        where: `${where} (non-member)`,
        raw: res.raw,
        allowedNicknames: [],
      });
    }
  }
  phases[phase] = out;
}

async function organizerSnapshot(phase: string) {
  const e = `/events/${eventId}`;
  const calls: Array<[string, string, string]> = [
    ['GET organizer/members', 'GET', `${e}/organizer/members`],
    ['GET organizer/stats', 'GET', `${e}/organizer/stats`],
    ['GET rules', 'GET', `${e}/rules`],
  ];
  for (const [where, method, path] of calls) {
    const res = await api.call(method, path, { token: organizer.token });
    organizerVisits.push({ phase, rec: { viewer: personOf(organizer), where, raw: res.raw } });
  }
}

beforeAll(async () => {
  api = await createTestApi();
  const ev = await api.createEvent(N);
  eventId = ev.eventId;
  users = ev.users;
  organizer = ev.organizer;

  // six people, six cities, everything about each person unique and easy to search for
  people = [];
  for (const [i, u] of users.entries()) {
    const body = { ...api.profileFor(i), pincode: String(400001 + i * 11) };
    const res = await api.call('PUT', `/events/${eventId}/me/profile`, { token: u.token, body });
    expect(res.status).toBe(200);
    const claims = await api.ctx.auth.verifyToken(u.token);
    people.push({
      label: `user${i}`,
      email: u.email,
      userId: claims.userId,
      memberId: u.memberId!,
      nickname: u.nickname!,
      realName: body.realName,
      city: body.city,
      address: body.address,
      phone: body.phone,
      pincode: body.pincode,
    });
  }
  await api.call('PUT', `/events/${eventId}/me/wishlist`, {
    token: users[1]!.token,
    body: { productIds: ['books-01', 'music-02'] },
  });

  // two rules, then the pre-draw views
  const rule = (from: number, to: number, twoWay: boolean) =>
    api.call('POST', `/events/${eventId}/rules`, {
      token: organizer.token,
      body: { fromMemberId: users[from]!.memberId, toMemberId: users[to]!.memberId, twoWay },
    });
  expect((await rule(1, 2, true)).status).toBe(201);
  expect((await rule(3, 4, false)).status).toBe(201);
  await sweep('1 before the draw', users, true);
  await organizerSnapshot('before the draw');
  const check = await api.call('POST', `/events/${eventId}/draw/check`, { token: organizer.token });
  organizerVisits.push({
    phase: 'before the draw',
    rec: { viewer: people[0]!, where: 'POST draw/check', raw: check.raw },
  });

  // the draw
  const res = await api.call('POST', `/events/${eventId}/draw`, { token: organizer.token });
  draw = { status: res.status, raw: res.raw };
  organizerVisits.push({
    phase: 'draw',
    rec: { viewer: people[0]!, where: 'POST draw', raw: res.raw },
  });
  await sweep('2 after the draw', users, true);
  await organizerSnapshot('after the draw');

  // everyone orders and chats
  orderIds = [];
  for (const u of users) {
    const cat = await api.call('GET', `${`/events/${eventId}`}/me/catalog`, { token: u.token });
    const placed = await api.call('POST', `/events/${eventId}/me/order`, {
      token: u.token,
      body: { productId: cat.body.products[0].productId },
    });
    expect(placed.status).toBe(201);
    orderIds.push(placed.body.orderId);
    await api.call('POST', `/events/${eventId}/threads/to-my-receiver/messages`, {
      token: u.token,
      body: { questionId: 'q-colour' },
    });
    await api.call('POST', `/events/${eventId}/threads/event/messages`, {
      token: u.token,
      body: { stickerId: 'cheer-order-placed' },
    });
  }
  for (const u of users) {
    await api.call('POST', `/events/${eventId}/threads/to-my-santa/messages`, {
      token: u.token,
      body: { questionId: 'q-colour', answerId: 'q-colour:blue' },
    });
    await api.call('POST', `/events/${eventId}/threads/to-my-santa/messages`, {
      token: u.token,
      body: { stickerId: 'thank-you-santa' },
    });
  }
  await sweep('3 orders placed and chats', users);
  await organizerSnapshot('orders placed');

  // a mix of delivery states: one delivered, one shipped, the rest still placed
  const ops = await api.login('ops@local.test');
  const advance = async (orderId: string, steps: number) => {
    for (let s = 0; s < steps; s++)
      await api.call('POST', `/ops/orders/${orderId}/status`, { token: ops.token, body: {} });
  };
  await advance(orderIds[0]!, 3);
  await advance(orderIds[1]!, 2);
  // Everyone tries an unboxing reaction: only the receiver of the delivered gift may, and the
  // sweep below then checks the Santa's match (with the reaction) and every incoming view.
  const reacted: number[] = [];
  for (const u of users) {
    const r = await api.call('POST', `/events/${eventId}/me/incoming/reaction`, {
      token: u.token,
      body: { reactionId: 'loved-it' },
    });
    reacted.push(r.status);
  }
  expect(reacted.filter((s) => s === 200)).toHaveLength(1);
  expect(reacted.filter((s) => s === 409)).toHaveLength(users.length - 1);
  // Everyone guesses that user0 is their Santa, typing user0's real name. Only the receiver of
  // the delivered gift may guess (user0 is their Santa, so they are right); the others are
  // refused. Nothing in any reply may show the name or whether a guess was right.
  const guessed: number[] = [];
  for (const u of users) {
    const r = await api.call('POST', `/events/${eventId}/me/guess`, {
      token: u.token,
      body: { name: people[0]!.realName },
    });
    guessed.push(r.status);
    if (r.status === 200)
      expect(r.body).toEqual({ revealed: false, canGuess: false, guessed: true });
  }
  expect(guessed.filter((s) => s === 200)).toHaveLength(1);
  expect(guessed.filter((s) => s === 409)).toHaveLength(users.length - 1);
  await sweep('4 gifts shipped and delivered', users);
  const opsRes = await api.call('GET', '/ops/orders', { token: ops.token });
  opsRaw = opsRes.raw;
  await organizerSnapshot('delivery under way');

  // Someone leaves and the loop is repaired. Whoever it is must not be the receiver of a gift that
  // has already shipped (users 0 and 1 hold the delivered and the shipped order): that is refused.
  const { giverOf: santaOf } = await relationsNow(users);
  const leaverUser = users
    .slice(1)
    .find((u) => ![personOf(users[0]!), personOf(users[1]!)].includes(santaOf.get(personOf(u))!))!;
  leaver = personOf(leaverUser);
  const left = await api.call('POST', `/events/${eventId}/me/leave`, { token: leaverUser.token });
  expect(left.status).toBe(200);
  await sweep(
    '5 after a member left',
    users.filter((u) => u !== leaverUser),
  );
  await organizerSnapshot('after a leave');

  // Reveal day: everyone may now see their own Santa's nickname and the leaderboard, but still no
  // real name, city, address or id of anyone, and still no time of day.
  const stayed = users.filter((u) => u !== leaverUser);
  const revealed = await api.call('POST', `/events/${eventId}/reveal`, { token: organizer.token });
  expect(revealed.status).toBe(200);
  const { receiverOf: receiverNow } = await relationsNow(stayed);
  detective = receiverNow.get(people[0]!)!;
  await sweep('6 after the reveal', stayed, true, [detective.nickname]);
  await organizerSnapshot('after the reveal');
}, 120_000);

afterAll(() => api.cleanup());

const allVisits = () => Object.values(phases).flat();

function problemsIn(phase: string): string[] {
  return phases[phase]!.flatMap((v) =>
    checkMemberResponse(v, people, {
      allowedNicknames: v.allowedNicknames,
      ...(v.ownData ? { ownData: true } : {}),
      ...(v.skipCities ? { skipCities: true } : {}),
      ...(v.skipKeys ? { skipKeys: true } : {}),
    }),
  );
}

describe('the scanner itself catches leaks (positive controls)', () => {
  it("finds another member's details, and ignores the viewer's own", () => {
    const [a, b] = people as [Person, Person];
    expect(leaksOf(`{"x":"${b.realName}"}`, a, people)).toEqual(["user1's realName"]);
    expect(
      leaksOf(`{"x":"${b.address}","y":"${b.phone}","z":"${b.email}"}`, a, people),
    ).toHaveLength(3);
    expect(leaksOf(`{"c":"${b.city}"}`, a, people)).toEqual(["user1's city"]);
    expect(leaksOf(`{"c":"${b.city}"}`, a, people, { skipCities: true })).toEqual([]);
    expect(leaksOf(`{"x":"${a.realName}","y":"${a.address}"}`, a, people)).toEqual([]);
    expect(leaksOf(`{"u":"${b.userId}","m":"${b.memberId}"}`, a, people)).toHaveLength(2);
    expect(nicknamesIn(`{"n":"${b.nickname}"}`, a, people)).toEqual(["user1's nickname"]);
    expect(nicknamesIn(`{"n":"${b.nickname}"}`, a, people, [b.nickname])).toEqual([]);
    expect([...keysIn({ a: [{ b: 1 }], c: { d: 2 } })].sort()).toEqual(['a', 'b', 'c', 'd']);
  });

  it('flags forbidden fields and personal keys outside the own profile', () => {
    const a = people[0]!;
    const rec = (raw: string): Recorded => ({ viewer: a, where: 'probe', raw });
    expect(checkMemberResponse(rec('{"giverId":"x"}'), people)).toHaveLength(1);
    expect(checkMemberResponse(rec('{"realName":"Me"}'), people)).toHaveLength(1);
    expect(checkMemberResponse(rec('{"realName":"Me"}'), people, { ownData: true })).toEqual([]);
    expect(checkMemberResponse(rec('{"PK":"EVENT#1"}'), people)).toHaveLength(1);
    // a time of day is flagged; a bare date is fine
    expect(checkMemberResponse(rec('{"when":"2026-12-18T10:15:00.000Z"}'), people)).toHaveLength(1);
    expect(checkMemberResponse(rec('{"date":"2026-12-18"}'), people)).toEqual([]);
    expect(exactTimesIn('a 2026-12-18 10:15 b 2026-12-19T01:02:03Z')).toHaveLength(2);
    expect(
      checkOrganizerResponse(rec(`{"nickname":"${people[1]!.nickname}"}`), people).length,
    ).toBeGreaterThan(0);
  });

  it('the scenario is really rich: six cities, five other people, real data in the responses', () => {
    expect(new Set(people.map((p) => p.city)).size).toBe(N);
    expect(new Set(people.map((p) => p.pincode)).size).toBe(N);
    const ownProfile = phases['2 after the draw']!.find(
      (v) => v.where === 'GET me/profile' && v.viewer === people[2],
    )!;
    expect(ownProfile.raw).toContain(people[2]!.address); // a member does see their own details
    expect(allVisits().length).toBeGreaterThan(300);
  });
});

describe('member-facing endpoints, called as every member', () => {
  for (const phase of [
    '1 before the draw',
    '2 after the draw',
    '3 orders placed and chats',
    '4 gifts shipped and delivered',
    '5 after a member left',
    '6 after the reveal',
  ]) {
    it(`${phase}: no response has another member's name, city, address, phone, email, userId or memberId, nor any database field`, () => {
      expect(problemsIn(phase)).toEqual([]);
    });
  }

  it('Guess your Santa: before the reveal nobody learns a result; after it, only their own Santa and the detectives, by nickname', () => {
    for (const phase of [
      '2 after the draw',
      '4 gifts shipped and delivered',
      '5 after a member left',
    ]) {
      for (const v of phases[phase]!.filter((x) => x.where === 'GET reveal')) {
        const body = JSON.parse(v.raw);
        expect(body.revealed, `${phase} ${v.viewer.label}`).toBe(false);
        expect(Object.keys(body).sort()).toEqual(['canGuess', 'guessed', 'revealed']);
      }
    }
    const after = phases['6 after the reveal']!.filter(
      (x) => x.where === 'GET reveal' && !x.where.endsWith('(non-member)'),
    );
    expect(after.length).toBe(N - 1);
    for (const v of after) {
      const body = JSON.parse(v.raw);
      expect(body.revealed).toBe(true);
      expect(body.mySecretSanta?.nickname ?? null).toBe(v.santa?.nickname ?? null);
      expect(body.leaderboard).toEqual({
        guesses: 1,
        correct: 1,
        detectives: [{ rank: 1, nickname: detective.nickname }],
      });
      expect(body.guessedRight).toBe(v.viewer === detective ? true : null);
      expect(body.myReceiverGuessedMe).toBe(v.viewer === people[0] ? true : null);
    }
  });

  it('also holds for a person who is not in the event (they only ever get 403)', () => {
    const strangers = allVisits().filter((v) => v.where.endsWith('(non-member)'));
    expect(strangers.length).toBeGreaterThanOrEqual(6);
    for (const v of strangers) expect(JSON.parse(v.raw).error.code).toBe('FORBIDDEN');
  });

  it("every nickname that appears is the viewer's own, the receiver's (in the match), or an event-chat sender", () => {
    for (const v of allVisits()) {
      if (v.where === 'GET me/match' && v.receiver) {
        expect(v.raw).toContain(v.receiver.nickname);
      }
    }
    // nobody ever sees a nickname in the private chats, only SANTA or RECEIVER
    for (const v of allVisits().filter((x) => x.where.startsWith('GET to-my-'))) {
      for (const p of people) expect(v.raw, v.where).not.toContain(p.nickname);
    }
  });
});

describe("a Santa sees only the receiver's nickname, tastes, budget, order-by date and own order", () => {
  it('has exactly those fields', () => {
    const matches = allVisits().filter((v) => v.where === 'GET me/match' && v.receiver);
    expect(matches.length).toBeGreaterThanOrEqual(N);
    for (const v of matches) {
      const body = JSON.parse(v.raw);
      expect(
        Object.keys(body).every((k) => ['receiver', 'budgetInr', 'orderBy', 'myOrder'].includes(k)),
        v.raw,
      ).toBe(true);
      expect(Object.keys(body.receiver).sort()).toEqual([
        'dislikes',
        'interestTags',
        'likes',
        'nickname',
        'wishlist',
      ]);
      if (body.myOrder) {
        // `reaction` (id, label, emoji: no date) appears once the receiver has reacted.
        const keys = Object.keys(body.myOrder).sort();
        expect([
          ['orderId', 'product', 'status'],
          ['orderId', 'product', 'reaction', 'status'],
        ]).toContainEqual(keys);
        if (body.myOrder.reaction)
          expect(Object.keys(body.myOrder.reaction).sort()).toEqual(['emoji', 'id', 'label']);
      }
    }
  });
});

describe('a receiver never receives anything that identifies their Santa', () => {
  it("no response to the receiver contains the Santa's id, nickname, name, city, address, phone or email", () => {
    const receiverVisits = [
      ...phases['2 after the draw']!,
      ...phases['3 orders placed and chats']!,
      ...phases['4 gifts shipped and delivered']!,
    ].filter(
      // The event chat shows every sender's nickname, and /constants lists every city, by design.
      (v) => v.giver && v.where !== 'GET event chat' && v.where !== 'GET /constants',
    );
    expect(receiverVisits.length).toBeGreaterThan(100);

    for (const v of receiverVisits) {
      const g = v.giver!;
      for (const [field, value] of Object.entries({
        nickname: g.nickname,
        realName: g.realName,
        city: g.city,
        address: g.address,
        phone: g.phone,
        pincode: g.pincode,
        email: g.email,
        userId: g.userId,
        memberId: g.memberId,
      })) {
        // The viewer's own details (and their own receiver's nickname) are legitimate: skip those.
        if (v.viewer[field as keyof Person] === value) continue;
        if (field === 'nickname' && v.receiver?.nickname === value) continue;
        expect(
          v.raw,
          `${v.where} as ${v.viewer.label} contains the Santa's ${field}`,
        ).not.toContain(value);
      }
    }
  });

  it('has no giver, sender or sender-id fields, and no timestamps on the incoming gift', () => {
    for (const v of allVisits().filter((x) => x.giver)) {
      const keys = keysIn(JSON.parse(v.raw));
      for (const hint of GIVER_HINT_KEYS)
        expect(keys.has(hint), `${v.where} has "${hint}"`).toBe(false);
      if (v.where === 'GET me/incoming') {
        for (const stamp of ['at', 'createdAt', 'history', 'orderId', 'orderBy'])
          expect(keys.has(stamp)).toBe(false);
      }
    }
  });

  it('shows the product only after DELIVERED', () => {
    const incoming = phases['4 gifts shipped and delivered']!.filter(
      (v) => v.where === 'GET me/incoming',
    );
    const bodies = incoming.map((v) => JSON.parse(v.raw));
    // one delivered, one shipped, and four that are only placed (which a receiver cannot see yet)
    const count = (s: string) => bodies.filter((b) => b.status === s).length;
    expect([count('DELIVERED'), count('ON_ITS_WAY'), count('NONE')]).toEqual([1, 1, 4]);
    for (const b of bodies) {
      if (b.status === 'DELIVERED') {
        // the only delivered receiver in this phase has sent an unboxing reaction
        expect(Object.keys(b).sort()).toEqual(['date', 'myReaction', 'product', 'status']);
        expect(Object.keys(b.myReaction).sort()).toEqual(['emoji', 'id', 'label']);
      } else if (b.status === 'ON_ITS_WAY') {
        expect(Object.keys(b).sort()).toEqual(['date', 'status']);
      } else {
        expect(Object.keys(b)).toEqual(['status']);
      }
    }
    // While orders are merely placed, no receiver can tell anything has been ordered.
    for (const earlier of ['2 after the draw', '3 orders placed and chats']) {
      for (const v of phases[earlier]!.filter((x) => x.where === 'GET me/incoming')) {
        expect(JSON.parse(v.raw)).toEqual({ status: 'NONE' });
      }
    }
  });

  it('notification and message responses carry only whitelisted fields', () => {
    for (const v of allVisits().filter((x) => x.where === 'GET /me/notifications')) {
      for (const n of JSON.parse(v.raw).notifications ?? []) {
        expect(Object.keys(n).sort()).toEqual([
          'date',
          'eventId',
          'notifId',
          'read',
          'text',
          'type',
        ]);
      }
    }
    for (const v of allVisits().filter((x) => x.where.startsWith('GET to-my-'))) {
      for (const m of JSON.parse(v.raw).messages ?? []) {
        expect(['SANTA', 'RECEIVER']).toContain(m.fromRole);
        expect(
          Object.keys(m).every((k) =>
            ['msgId', 'date', 'fromRole', 'questionId', 'answerId', 'stickerId'].includes(k),
          ),
        ).toBe(true);
      }
    }
    // there really were messages to check
    const withMessages = allVisits().filter(
      (x) => x.where === 'GET to-my-santa' && (JSON.parse(x.raw).messages ?? []).length > 0,
    );
    expect(withMessages.length).toBeGreaterThan(5);
  });
});

describe("no time finer than a day reaches a member, and nothing moves at the Santa's click", () => {
  const DAY = /^\d{4}-\d{2}-\d{2}$/;

  it('no member-facing response in any phase has a time of day', () => {
    const offenders = allVisits()
      .filter((v) => !v.skipKeys) // /constants is a static list
      .flatMap((v) => exactTimesIn(v.raw).map((t) => `${v.where} as ${v.viewer.label}: ${t}`));
    expect(offenders).toEqual([]);
    expect(allVisits().length).toBeGreaterThan(300);
  });

  it('no member-facing response has an exact-time field at all (at, createdAt, updatedAt)', () => {
    for (const v of allVisits()) {
      const keys = keysIn(JSON.parse(v.raw));
      for (const k of ['at', 'createdAt', 'updatedAt'] as const) {
        expect(keys.has(k), `${v.where} has "${k}"`).toBe(false);
      }
    }
  });

  it('every notification, message and incoming-gift date is a plain YYYY-MM-DD day', () => {
    let seen = 0;
    for (const v of allVisits()) {
      const body = JSON.parse(v.raw);
      const dates: unknown[] = [
        ...(body.notifications ?? []).map((n: { date: string }) => n.date),
        ...(body.messages ?? []).map((m: { date: string }) => m.date),
        ...(v.where === 'GET me/incoming' && body.date !== undefined ? [body.date] : []),
      ];
      for (const d of dates) {
        expect(d, v.where).toMatch(DAY);
        seen++;
      }
    }
    expect(seen).toBeGreaterThan(100);
  });

  it('the event chat has no order or delivery cheers: only "Can\'t wait!" and stickers', async () => {
    const constants = JSON.parse(allVisits().find((v) => v.where === 'GET /constants')!.raw) as {
      eventCheers: Array<{ id: string; label: string }>;
    };
    expect(constants.eventCheers).toEqual([{ id: 'cheer-cant-wait', label: "Can't wait!" }]);
    for (const id of ['cheer-order-placed', 'cheer-gift-arrived', 'cheer-anything-else']) {
      const res = await api.call('POST', `/events/${eventId}/threads/event/messages`, {
        token: users[0]!.token,
        body: { stickerId: id },
      });
      expect(res.status, id).toBe(400);
      expect(res.body.error.code).toBe('INVALID_MESSAGE');
    }
    // and the allowed cheer still works
    const ok = await api.call('POST', `/events/${eventId}/threads/event/messages`, {
      token: users[0]!.token,
      body: { stickerId: 'cheer-cant-wait' },
    });
    expect(ok.status).toBe(201);
    expect(ok.body.date).toMatch(DAY);
  });

  it('placing an order changes nothing a receiver can see; it shows up only when the gift is packed', async () => {
    const ev = await api.drawnEvent(4);
    const gives = await api.whoGivesToWhom(ev.eventId, ev.users);
    const santa = ev.users[1]!;
    const receiver = ev.users.find((u) => u.nickname === gives.get(santa.nickname!))!;
    const view = async () => ({
      incoming: await api.call('GET', `/events/${ev.eventId}/me/incoming`, {
        token: receiver.token,
      }),
      notes: await api.call('GET', '/me/notifications', { token: receiver.token }),
      thread: await api.call('GET', `/events/${ev.eventId}/threads/to-my-santa/messages`, {
        token: receiver.token,
      }),
    });
    const snapshot = async () => {
      const v = await view();
      return JSON.stringify([v.incoming.body, v.notes.body, v.thread.body]);
    };

    const before = await snapshot();
    const cat = await api.call('GET', `/events/${ev.eventId}/me/catalog`, { token: santa.token });
    const placed = await api.call('POST', `/events/${ev.eventId}/me/order`, {
      token: santa.token,
      body: { productId: cat.body.products[0].productId },
    });
    expect(placed.status).toBe(201);
    expect(await snapshot()).toBe(before); // identical: the Santa's click is invisible

    // the simulator packs it later (not at the click), and only then does the receiver hear
    api.clock.now = new Date(api.clock.now.getTime() + 31_000);
    expect((await runFulfilmentSimulator(api.ctx)).advanced).toBeGreaterThanOrEqual(1);
    const after = await view();
    expect(after.incoming.body).toEqual({ status: 'ON_ITS_WAY', date: expect.stringMatching(DAY) });
    const types = after.notes.body.notifications.map((n: { type: string }) => n.type);
    expect(types).toContain('GIFT_ON_ITS_WAY');
    expect(exactTimesIn(after.notes.raw)).toEqual([]);
  });
});

describe('the organizer sees real names and profile status only', () => {
  it('no organizer response has nicknames, cities, addresses, phones, emails, userIds or assignments', () => {
    expect(organizerVisits.length).toBeGreaterThanOrEqual(17); // 5 snapshots x 3 + check + draw
    const problems = organizerVisits.flatMap(({ phase, rec }) =>
      checkOrganizerResponse(rec, people, { allowMemberIds: true }).map((p) => `[${phase}] ${p}`),
    );
    expect(problems).toEqual([]);
  });

  it('the draw response and the draw check say nothing about who gives to whom', () => {
    expect(draw.status).toBe(200);
    expect(Object.keys(JSON.parse(draw.raw)).sort()).toEqual([
      'memberCount',
      'orderBy',
      'status',
      'tight',
    ]);
    expect(
      checkOrganizerResponse({ viewer: people[0]!, where: 'POST draw', raw: draw.raw }, people),
    ).toEqual([]);
  });

  it('does show real names and profile status (so the checks are not passing on empty data)', () => {
    const members = organizerVisits.find(
      (v) => v.phase === 'after the draw' && v.rec.where === 'GET organizer/members',
    )!;
    for (const p of people) expect(members.rec.raw).toContain(p.realName);
    expect(
      JSON.parse(members.rec.raw).members.every((m: { profileDone: boolean }) => m.profileDone),
    ).toBe(true);
    const rules = organizerVisits.find((v) => v.rec.where === 'GET rules')!;
    expect(rules.rec.raw).toContain(people[1]!.realName);
    // after the leave, the organizer sees who left, by real name only
    const afterLeave = organizerVisits.find(
      (v) => v.phase === 'after a leave' && v.rec.where === 'GET organizer/members',
    )!;
    expect(
      JSON.parse(afterLeave.rec.raw).members.filter((m: { status: string }) => m.status === 'LEFT'),
    ).toHaveLength(1);
    expect(afterLeave.rec.raw).toContain(leaver.realName);
    const stats = organizerVisits.find(
      (v) => v.phase === 'after a leave' && v.rec.where === 'GET organizer/stats',
    )!;
    expect(Object.keys(JSON.parse(stats.rec.raw)).sort()).toEqual([
      'delivered',
      'joined',
      'notOrdered',
      'placed',
      'profilesDone',
      'shipped',
    ]);
  });

  it('an impossible draw is explained with real names only', async () => {
    const ev = await api.createEvent(4);
    await api.fillProfiles(ev.eventId, ev.users);
    for (const g of [1, 2, 3]) {
      for (const r of [1, 2, 3]) {
        if (g !== r)
          await api.call('POST', `/events/${ev.eventId}/rules`, {
            token: ev.organizer.token,
            body: { fromMemberId: ev.users[g]!.memberId, toMemberId: ev.users[r]!.memberId },
          });
      }
    }
    const check = await api.call('POST', `/events/${ev.eventId}/draw/check`, {
      token: ev.organizer.token,
    });
    expect(check.body.ok).toBe(false);
    expect(check.raw).toContain('Person0 Lastname0');
    const nicks = ev.users.map((u) => u.nickname!);
    for (const n of nicks) expect(check.raw).not.toContain(n);
    expect(check.raw).not.toMatch(/Secret Lane|Delhi|Pune|Chennai|Kolkata|9876543\d{3}|@/);
    const attempt = await api.call('POST', `/events/${ev.eventId}/draw`, {
      token: ev.organizer.token,
    });
    expect(attempt.status).toBe(422);
    for (const n of nicks) expect(attempt.raw).not.toContain(n);
  });
});

describe('the fulfilment team sees where to ship and what, never who gives', () => {
  it('has addresses by design but no nicknames, ids, emails or giver fields', () => {
    expect(opsRaw).toContain(people[2]!.address);
    for (const p of people) {
      expect(opsRaw).not.toContain(p.nickname);
      expect(opsRaw).not.toContain(p.memberId);
      expect(opsRaw).not.toContain(p.userId);
      expect(opsRaw).not.toContain(p.email);
    }
    expect(opsRaw).not.toContain(eventId);
    const keys = keysIn(JSON.parse(opsRaw));
    for (const k of [
      'giverId',
      'receiverId',
      'eventId',
      'userId',
      'memberId',
      'nickname',
      'history',
    ])
      expect(keys.has(k), k).toBe(false);
  });
});

describe('logs', () => {
  it('never contain real names, addresses, phones or emails (only ids)', () => {
    const text = api.logs.join('\n');
    for (const p of people) {
      for (const secret of [p.realName, p.address, p.phone, p.email, p.pincode])
        expect(text).not.toContain(secret);
    }
  });
});

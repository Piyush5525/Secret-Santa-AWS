import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createTestApi, type TestApi, type TestUser } from './harness';

let api: TestApi;
let ops: TestUser;
beforeAll(async () => {
  api = await createTestApi();
  ops = await api.login('ops@local.test');
});
afterAll(() => api.cleanup());

type Drawn = Awaited<ReturnType<TestApi['drawnEvent']>>;

/** The harness gives users[i] the real name `Person{i} Lastname{i}`. */
const realNameOf = (ev: Drawn, u: TestUser) =>
  `Person${ev.users.indexOf(u)} Lastname${ev.users.indexOf(u)}`;

/** Who gives to each user, as TestUser -> TestUser. */
async function santas(ev: Drawn) {
  const gives = await api.whoGivesToWhom(ev.eventId, ev.users);
  const santaOf = new Map<TestUser, TestUser>();
  for (const giver of ev.users) {
    const receiver = ev.users.find((u) => u.nickname === gives.get(giver.nickname!))!;
    santaOf.set(receiver, giver);
  }
  return santaOf;
}

/** `giver` orders for their receiver and ops moves it forward `steps` times (3 = DELIVERED). */
async function deliver(ev: Drawn, giver: TestUser, steps = 3) {
  const cat = await api.call('GET', `/events/${ev.eventId}/me/catalog`, { token: giver.token });
  const placed = await api.call('POST', `/events/${ev.eventId}/me/order`, {
    token: giver.token,
    body: { productId: cat.body.products[0].productId },
  });
  expect(placed.status).toBe(201);
  for (let i = 0; i < steps; i++) {
    const r = await api.call('POST', `/ops/orders/${placed.body.orderId}/status`, {
      token: ops.token,
      body: {},
    });
    expect(r.status).toBe(200);
  }
  return placed.body.orderId as string;
}

const guess = (ev: Drawn, u: TestUser, body: unknown) =>
  api.call('POST', `/events/${ev.eventId}/me/guess`, { token: u.token, body });
const reveal = (ev: Drawn, u: TestUser) =>
  api.call('GET', `/events/${ev.eventId}/reveal`, { token: u.token });
const revealNow = (ev: Drawn, u: TestUser) =>
  api.call('POST', `/events/${ev.eventId}/reveal`, { token: u.token });

describe('Guess your Santa', () => {
  it('full game: guesses stay secret until the reveal, then results and the leaderboard show', async () => {
    const ev = await api.drawnEvent(4);
    const santaOf = await santas(ev);
    const [a, b, c, d] = ev.users as [TestUser, TestUser, TestUser, TestUser];
    for (const u of ev.users) await deliver(ev, santaOf.get(u)!);

    // before guessing: everyone may guess
    expect((await reveal(ev, a)).body).toEqual({ revealed: false, canGuess: true, guessed: false });

    // a: right (full name, typed sloppily); b: right (first name only); c: wrong; d: no guess
    const right = await guess(ev, a, {
      name: `  ${realNameOf(ev, santaOf.get(a)!).toUpperCase()} `,
    });
    const firstOnly = await guess(ev, b, { name: `Person${ev.users.indexOf(santaOf.get(b)!)}` });
    const wrongName = ev.users.find((u) => u !== c && u !== santaOf.get(c))!;
    const wrong = await guess(ev, c, { name: realNameOf(ev, wrongName) });
    for (const r of [right, firstOnly, wrong]) {
      expect(r.status).toBe(200);
      // the same answer whether right or wrong: nothing to learn before the reveal
      expect(r.body).toEqual({ revealed: false, canGuess: false, guessed: true });
    }
    expect((await guess(ev, a, { name: 'Somebody Else' })).body.error.code).toBe('ALREADY_GUESSED');

    // nobody, not even the Santa, hears about guesses before the reveal
    for (const u of ev.users) {
      const notes = await api.repo.listNotifications(u.memberId!, 100);
      expect(notes.some((n) => n.type === 'SANTA_REVEALED')).toBe(false);
      expect(JSON.stringify((await reveal(ev, u)).body)).not.toContain('Right');
    }

    // only the organizer can reveal
    const notOrganizer = ev.users.find((u) => u !== ev.organizer)!;
    expect((await revealNow(ev, notOrganizer)).status).toBe(403);
    const done = await revealNow(ev, ev.organizer);
    expect(done.status).toBe(200);
    expect(done.body.revealed).toBe(true);

    const nick = (u: TestUser) => u.nickname!;
    const viewOf = async (u: TestUser) => (await reveal(ev, u)).body;

    const va = await viewOf(a);
    expect(Object.keys(va).sort()).toEqual([
      'guessed',
      'guessedRight',
      'leaderboard',
      'myReceiverGuessedMe',
      'mySecretSanta',
      'revealed',
    ]);
    expect(va).toMatchObject({
      revealed: true,
      guessed: true,
      guessedRight: true,
      mySecretSanta: { nickname: nick(santaOf.get(a)!) },
      leaderboard: {
        guesses: 3,
        correct: 2,
        detectives: [
          { rank: 1, nickname: nick(a) },
          { rank: 2, nickname: nick(b) },
        ],
      },
    });
    expect((await viewOf(b)).guessedRight).toBe(true);
    expect((await viewOf(c)).guessedRight).toBe(false);
    const vd = await viewOf(d);
    expect([vd.guessed, vd.guessedRight]).toEqual([false, null]);

    // each Santa learns whether their receiver guessed them
    const expected = new Map<TestUser, boolean | null>([
      [a, true],
      [b, true],
      [c, false],
      [d, null],
    ]);
    for (const [receiver, result] of expected) {
      expect((await viewOf(santaOf.get(receiver)!)).myReceiverGuessedMe).toBe(result);
    }

    // everyone active was notified once
    for (const u of ev.users) {
      const notes = await api.repo.listNotifications(u.memberId!, 100);
      expect(notes.filter((n) => n.type === 'SANTA_REVEALED')).toHaveLength(1);
    }

    // after the reveal: no more guesses, no second reveal
    expect((await guess(ev, d, { name: 'Anyone Here' })).body.error.code).toBe('ALREADY_REVEALED');
    expect((await revealNow(ev, ev.organizer)).body.error.code).toBe('ALREADY_REVEALED');
  });

  it('refuses a guess before delivery (NOT_DELIVERED) at every step', async () => {
    const ev = await api.drawnEvent(3);
    const santaOf = await santas(ev);
    const me = ev.users[1]!;
    const santa = santaOf.get(me)!;
    const name = realNameOf(ev, santa);

    expect((await guess(ev, me, { name })).body.error.code).toBe('NOT_DELIVERED');
    const cat = await api.call('GET', `/events/${ev.eventId}/me/catalog`, { token: santa.token });
    const placed = await api.call('POST', `/events/${ev.eventId}/me/order`, {
      token: santa.token,
      body: { productId: cat.body.products[0].productId },
    });
    for (let step = 0; step < 3; step++) {
      const r = await guess(ev, me, { name });
      expect(r.status).toBe(409);
      expect(r.body.error.code).toBe('NOT_DELIVERED');
      expect((await reveal(ev, me)).body.canGuess).toBe(false);
      await api.call('POST', `/ops/orders/${placed.body.orderId}/status`, {
        token: ops.token,
        body: {},
      });
    }
    expect((await reveal(ev, me)).body.canGuess).toBe(true);
    expect((await guess(ev, me, { name })).status).toBe(200);
  });

  it('a first name shared with someone else does not count; the full name does', async () => {
    const ev = await api.createEvent(4);
    // users 0 and 1 both have the first name "Asha"
    for (let i = 0; i < ev.users.length; i++) {
      const body = api.profileFor(i);
      if (i < 2) body.realName = `Asha Surname${i}`;
      const r = await api.call('PUT', `/events/${ev.eventId}/me/profile`, {
        token: ev.users[i]!.token,
        body,
      });
      expect(r.status).toBe(200);
    }
    expect(
      (await api.call('POST', `/events/${ev.eventId}/draw`, { token: ev.organizer.token })).status,
    ).toBe(200);
    const drawn = { ...ev, draw: {} } as Drawn;
    const santaOf = await santas(drawn);
    // receivers whose Santa is one of the two Ashas (and who are not an Asha themselves)
    const asha = ev.users.slice(0, 2);
    const receivers = ev.users.filter((u) => asha.includes(santaOf.get(u)!) && !asha.includes(u));
    for (const u of ev.users) await deliver(drawn, santaOf.get(u)!);
    for (const [i, u] of receivers.entries()) {
      const santaName = `Asha Surname${ev.users.indexOf(santaOf.get(u)!)}`;
      expect((await guess(drawn, u, { name: i === 0 ? 'Asha' : santaName })).status).toBe(200);
    }
    expect((await revealNow(drawn, ev.organizer)).status).toBe(200);
    for (const [i, u] of receivers.entries()) {
      expect((await reveal(drawn, u)).body.guessedRight).toBe(i !== 0);
    }
  });

  it('reveal needs a draw first (NOT_DRAWN), and validation rejects junk', async () => {
    const ev = await api.createEvent(3);
    const r = await revealNow(ev as unknown as Drawn, ev.organizer);
    expect(r.status).toBe(409);
    expect(r.body.error.code).toBe('NOT_DRAWN');
    expect(
      (await api.call('GET', `/events/${ev.eventId}/reveal`, { token: ev.organizer.token })).body,
    ).toEqual({ revealed: false, canGuess: false, guessed: false });

    const drawn = await api.drawnEvent(3);
    for (const body of [{}, { name: 'X' }, { name: '007' }, { name: 'Riya', extra: 1 }, []]) {
      const g = await guess(drawn, drawn.users[0]!, body);
      expect(g.status, JSON.stringify(body)).toBe(400);
      expect(g.body.error.code).toBe('VALIDATION_ERROR');
    }
  });

  it('permissions: no token is 401, a non-member is 403', async () => {
    const ev = await api.drawnEvent(3);
    for (const [method, path] of [
      ['POST', `/events/${ev.eventId}/me/guess`],
      ['GET', `/events/${ev.eventId}/reveal`],
      ['POST', `/events/${ev.eventId}/reveal`],
    ] as const) {
      expect((await api.call(method, path, { body: { name: 'Some One' } })).status).toBe(401);
      const stranger = await api.login();
      expect(
        (await api.call(method, path, { token: stranger.token, body: { name: 'Some One' } }))
          .status,
      ).toBe(403);
    }
  });

  it('never shows a real name, an id or a date to anyone, before or after the reveal', async () => {
    const ev = await api.drawnEvent(4);
    const santaOf = await santas(ev);
    for (const u of ev.users) await deliver(ev, santaOf.get(u)!);
    for (const u of ev.users) await guess(ev, u, { name: realNameOf(ev, santaOf.get(u)!) });
    const raws: string[] = [];
    for (const u of ev.users) raws.push((await reveal(ev, u)).raw);
    raws.push((await revealNow(ev, ev.organizer)).raw);
    for (const u of ev.users) raws.push((await reveal(ev, u)).raw);
    for (const raw of raws) {
      for (const u of ev.users) {
        expect(raw).not.toContain(realNameOf(ev, u));
        expect(raw).not.toContain(`Person${ev.users.indexOf(u)}`);
        expect(raw).not.toContain(u.memberId!);
        expect(raw).not.toContain(u.email);
      }
      expect(raw).not.toMatch(/\d{4}-\d{2}-\d{2}/);
    }
    // the typed name itself is never stored, only right/wrong
    const orders = await api.repo.listEventOrders(ev.eventId);
    for (const o of orders) expect(Object.keys(o.guess!).sort()).toEqual(['at', 'correct']);
  });
});

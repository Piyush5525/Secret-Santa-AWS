import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { runFulfilmentSimulator, runReminders } from '../src/jobs';
import { COUNTDOWN_DAYS } from '../src/jobs/reminders';
import { STEP_MS } from '../src/jobs/fulfilmentSimulator';
import { loadProducts } from '../../../seed/catalog';
import { createTestApi, type TestApi, type TestUser } from './harness';

let api: TestApi;
beforeAll(async () => {
  api = await createTestApi();
});
afterAll(() => api.cleanup());
// Every test starts at the same moment; tests that travel in time must not affect the next one.
beforeEach(() => {
  api.clock.now = new Date('2026-12-10T06:00:00.000Z');
});

const products = loadProducts();
const SECOND = 1000;
const HOUR = 3600 * SECOND;

const at = (iso: string) => {
  api.clock.now = new Date(iso);
};

/**
 * A member's notifications, newest first, read straight from the database. (The tests move the
 * clock by days, which would expire the 12-hour login tokens, so they cannot always use the API.)
 */
async function notifications(user: TestUser) {
  return api.repo.listNotifications(user.memberId!, 100);
}

/** Sets the clock to `ms` after the order's last status change. */
async function afterLastChange(orderId: string, ms: number) {
  const order = (await api.repo.getOrder(orderId))!;
  api.clock.now = new Date(Date.parse(order.history.at(-1)!.at) + ms);
}

async function placeOrderFor(ev: Awaited<ReturnType<TestApi['drawnEvent']>>, giver: TestUser) {
  const gives = await api.whoGivesToWhom(ev.eventId, ev.users);
  const receiver = ev.users.find((u) => u.nickname === gives.get(giver.nickname!))!;
  const cat = await api.call('GET', `/events/${ev.eventId}/me/catalog`, { token: giver.token });
  const productId = cat.body.products[0].productId as string;
  const placed = await api.call('POST', `/events/${ev.eventId}/me/order`, {
    token: giver.token,
    body: { productId },
  });
  expect(placed.status).toBe(201);
  return { receiver, productId, orderId: placed.body.orderId as string };
}

describe('fulfilment simulator: an order reaches DELIVERED', () => {
  it('moves one step every 30 seconds (demo), notifying the giver and the receiver each time', async () => {
    const ev = await api.drawnEvent(4);
    const giver = ev.users[1]!;
    const { receiver, productId, orderId } = await placeOrderFor(ev, giver);
    const title = products.find((p) => p.productId === productId)!.title;
    const status = async () => (await api.repo.getOrder(orderId))!.status;

    const day = expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/);
    const incomingBody = async () =>
      (await api.call('GET', `/events/${ev.eventId}/me/incoming`, { token: receiver.token })).body;
    const gifts = async () =>
      (await notifications(receiver)).filter((n) =>
        ['GIFT_ON_ITS_WAY', 'ORDER_UPDATE', 'GIFT_ARRIVED'].includes(n.type),
      );

    // Placed, and too early for anything to move. The receiver has heard nothing at all.
    expect(await gifts()).toEqual([]);
    expect(await incomingBody()).toEqual({ status: 'NONE' });
    await afterLastChange(orderId, 29 * SECOND);
    expect(await runFulfilmentSimulator(api.ctx)).toEqual({ advanced: 0 });
    expect(await status()).toBe('PLACED');
    expect(await gifts()).toEqual([]);

    // PLACED -> PACKED: only now does the receiver get their "on its way" notice
    await afterLastChange(orderId, 31 * SECOND);
    expect((await runFulfilmentSimulator(api.ctx)).advanced).toBeGreaterThanOrEqual(1);
    expect(await status()).toBe('PACKED');
    expect((await gifts()).map((n) => n.type)).toEqual(['GIFT_ON_ITS_WAY']);
    expect(await incomingBody()).toEqual({ status: 'ON_ITS_WAY', date: day });

    // PACKED -> SHIPPED (and not again straight away)
    await afterLastChange(orderId, 31 * SECOND);
    await runFulfilmentSimulator(api.ctx);
    expect(await status()).toBe('SHIPPED');
    await runFulfilmentSimulator(api.ctx); // same instant: too soon for the next step
    expect(await status()).toBe('SHIPPED');
    expect(await incomingBody()).toEqual({ status: 'ON_ITS_WAY', date: day });

    // SHIPPED -> DELIVERED
    await afterLastChange(orderId, 31 * SECOND);
    await runFulfilmentSimulator(api.ctx);
    expect(await status()).toBe('DELIVERED');

    // history has every step, in order
    const order = (await api.repo.getOrder(orderId))!;
    expect(order.history.map((h) => h.status)).toEqual([
      'PLACED',
      'PACKED',
      'SHIPPED',
      'DELIVERED',
    ]);

    // a delivered order stays delivered
    await afterLastChange(orderId, 2 * HOUR);
    await runFulfilmentSimulator(api.ctx);
    expect(await status()).toBe('DELIVERED');

    // The giver heard about each step...
    const giverNotes = (await notifications(giver)).filter((n) => n.type === 'ORDER_UPDATE');
    expect(giverNotes.map((n) => n.text).reverse()).toEqual([
      'Your gift has been packed with love.',
      'Your gift is on its way to your receiver.',
      'Your gift was delivered. Shh, it is still a secret!',
    ]);
    // ...and the receiver heard "on its way", "heading your way" and "arrived", in that order.
    const receiverNotes = (await notifications(receiver))
      .filter((n) => ['GIFT_ON_ITS_WAY', 'ORDER_UPDATE', 'GIFT_ARRIVED'].includes(n.type))
      .reverse();
    expect(receiverNotes.map((n) => n.type)).toEqual([
      'GIFT_ON_ITS_WAY',
      'ORDER_UPDATE',
      'GIFT_ARRIVED',
    ]);
    expect(receiverNotes[0]!.text).toMatch(/on its way/i);
    expect(receiverNotes[1]!.text).toBe('Your gift has left the workshop and is heading your way.');
    expect(receiverNotes[2]!.text).toMatch(/arrived/i);

    // The product only shows up for the receiver once delivered, never in any message.
    const incoming = await api.call('GET', `/events/${ev.eventId}/me/incoming`, {
      token: receiver.token,
    });
    expect(incoming.body.status).toBe('DELIVERED');
    expect(incoming.body.product.title).toBe(title);
    const rawNotes = JSON.stringify(await notifications(receiver));
    expect(rawNotes).not.toContain(title);
    expect(rawNotes).not.toContain(productId);
    expect(rawNotes).not.toContain(giver.nickname!);
  });

  it('the giver never sees the delivery address, at any step', async () => {
    const ev = await api.drawnEvent(4);
    const giver = ev.users[2]!;
    const { receiver, orderId } = await placeOrderFor(ev, giver);
    const receiverIdx = ev.users.indexOf(receiver);
    const secret = api.profileFor(receiverIdx);

    const giverViews = async () => {
      const e = `/events/${ev.eventId}`;
      const views = [
        await api.call('GET', `${e}/me/match`, { token: giver.token }),
        await api.call('GET', `${e}/me/incoming`, { token: giver.token }),
        await api.call('GET', `${e}/me/catalog`, { token: giver.token }),
        await api.call('GET', `${e}/me/suggestions`, { token: giver.token }),
        await api.call('GET', `${e}/me/profile`, { token: giver.token }),
        await api.call('GET', `${e}`, { token: giver.token }),
        await api.call('GET', `${e}/threads/to-my-receiver/messages`, { token: giver.token }),
        await api.call('GET', '/me/notifications', { token: giver.token }),
      ];
      return views.map((v) => v.raw).join('\n');
    };
    const check = async () => {
      const all = await giverViews();
      for (const s of [secret.address, secret.phone, secret.realName, secret.pincode, 'shipTo']) {
        // the giver's own profile legitimately contains their own pincode; skip that shared value
        if (s === secret.pincode) continue;
        expect(all, `leaked ${s}`).not.toContain(s);
      }
      expect(all).not.toContain(receiver.email);
    };

    await check();
    for (let step = 0; step < 3; step++) {
      await afterLastChange(orderId, 31 * SECOND);
      await runFulfilmentSimulator(api.ctx);
      await check();
    }
    expect((await api.repo.getOrder(orderId))!.status).toBe('DELIVERED');
    // the address is only in the order itself, which ops can read
    const ops = await api.login('ops@local.test');
    const list = await api.call('GET', '/ops/orders', { token: ops.token });
    expect(list.raw).toContain(secret.address);
  });

  it('moves only one step per run, even after a long outage', async () => {
    const ev = await api.drawnEvent(3);
    const { orderId } = await placeOrderFor(ev, ev.users[1]!);
    await afterLastChange(orderId, 10 * 24 * HOUR);
    await runFulfilmentSimulator(api.ctx);
    expect((await api.repo.getOrder(orderId))!.status).toBe('PACKED');
  });

  it('in real mode each step takes a day', async () => {
    const ev = await api.drawnEvent(3);
    const { orderId } = await placeOrderFor(ev, ev.users[1]!);
    const real = { ...api.ctx, config: { ...api.config, fulfilmentSpeed: 'real' as const } };
    expect(STEP_MS.real).toBe(24 * HOUR);
    expect(STEP_MS.demo).toBe(30 * SECOND);

    await afterLastChange(orderId, 23 * HOUR);
    await runFulfilmentSimulator(real);
    expect((await api.repo.getOrder(orderId))!.status).toBe('PLACED'); // 30 seconds would be enough in demo
    await afterLastChange(orderId, 25 * HOUR);
    await runFulfilmentSimulator(real);
    expect((await api.repo.getOrder(orderId))!.status).toBe('PACKED');
  });

  it('works alongside ops and ignores cancelled orders', async () => {
    const ev = await api.drawnEvent(5);
    const kept = await placeOrderFor(ev, ev.users[1]!);
    const cancelled = await placeOrderFor(ev, ev.users[2]!);
    await api.repo.updateOrderStatus(
      cancelled.orderId,
      'PLACED',
      'CANCELLED',
      api.clock.now.toISOString(),
      [],
    );
    const ops = await api.login('ops@local.test');
    await api.call('POST', `/ops/orders/${kept.orderId}/status`, { token: ops.token, body: {} }); // ops: PACKED

    await afterLastChange(kept.orderId, 31 * SECOND);
    await runFulfilmentSimulator(api.ctx); // simulator: SHIPPED
    expect((await api.repo.getOrder(kept.orderId))!.status).toBe('SHIPPED');
    expect((await api.repo.getOrder(cancelled.orderId))!.status).toBe('CANCELLED');
    expect((await api.repo.getOrder(cancelled.orderId))!.history.map((h) => h.status)).toEqual([
      'PLACED',
      'CANCELLED',
    ]);
  });

  it('one failing order does not stop the others, and the log has ids only', async () => {
    const ev = await api.drawnEvent(5);
    const bad = await placeOrderFor(ev, ev.users[1]!);
    const good = await placeOrderFor(ev, ev.users[2]!);
    await afterLastChange(good.orderId, 31 * SECOND);

    const original = api.repo.updateOrderStatus.bind(api.repo);
    api.repo.updateOrderStatus = async (orderId, ...rest) => {
      if (orderId === bad.orderId) throw new RangeError('boom: 12 Secret Lane Number');
      return original(orderId, ...rest);
    };
    api.logs.length = 0;
    try {
      await runFulfilmentSimulator(api.ctx);
    } finally {
      api.repo.updateOrderStatus = original;
    }
    expect((await api.repo.getOrder(good.orderId))!.status).toBe('PACKED');
    expect((await api.repo.getOrder(bad.orderId))!.status).toBe('PLACED');
    expect(api.logs).toContain(`[error] fulfilment order=${bad.orderId} RangeError`);
    expect(api.logs.join('\n')).not.toContain('Secret Lane');
  });
});

describe('reminders', () => {
  const today = (iso: string) => at(`${iso}T06:00:00.000Z`); // 11:30 in India

  async function typesOf(user: TestUser) {
    return (await notifications(user)).map((n) => n.type);
  }
  const count = async (user: TestUser, type: string) =>
    (await typesOf(user)).filter((t) => t === type).length;

  it('before the draw: nudges only members without a finished profile, once a day', async () => {
    today('2026-12-01');
    const ev = await api.createEvent(4); // gift day 25 Dec, so no countdown yet
    await api.call('PUT', `/events/${ev.eventId}/me/profile`, {
      token: ev.users[1]!.token,
      body: api.profileFor(1),
    });
    await api.call('PUT', `/events/${ev.eventId}/me/profile`, {
      token: ev.users[2]!.token,
      body: api.profileFor(2),
    });

    const first = await runReminders(api.ctx);
    expect(first.sent).toBeGreaterThanOrEqual(2);
    expect(await count(ev.users[0]!, 'PROFILE_REMINDER')).toBe(1);
    expect(await count(ev.users[3]!, 'PROFILE_REMINDER')).toBe(1);
    expect(await count(ev.users[1]!, 'PROFILE_REMINDER')).toBe(0);
    expect(await count(ev.users[2]!, 'PROFILE_REMINDER')).toBe(0);
    expect(await count(ev.users[0]!, 'COUNTDOWN')).toBe(0); // 24 days to go

    // the same day again, a few hours later: nothing new
    api.clock.now = new Date(api.clock.now.getTime() + 3 * HOUR);
    await runReminders(api.ctx);
    expect(await count(ev.users[0]!, 'PROFILE_REMINDER')).toBe(1);

    // next day: one more
    today('2026-12-02');
    await runReminders(api.ctx);
    expect(await count(ev.users[0]!, 'PROFILE_REMINDER')).toBe(2);
    expect(await count(ev.users[1]!, 'PROFILE_REMINDER')).toBe(0);
  });

  it('does not nudge people who left, and stops once everyone has a profile', async () => {
    today('2026-12-01');
    const ev = await api.createEvent(4);
    await api.call('POST', `/events/${ev.eventId}/me/leave`, { token: ev.users[3]!.token });
    await api.fillProfiles(ev.eventId, ev.users.slice(0, 3));
    await runReminders(api.ctx);
    for (const u of ev.users) expect(await count(u, 'PROFILE_REMINDER')).toBe(0);
  });

  it('after the draw: nudges only Santas who have not ordered yet', async () => {
    at('2026-12-02T14:00:00.000Z'); // evening of 2 Dec in India
    const ev = await api.drawnEvent(4);
    await placeOrderFor(ev, ev.users[1]!);

    await runReminders(api.ctx);
    expect(await count(ev.users[1]!, 'ORDER_REMINDER')).toBe(0);
    for (const i of [0, 2, 3]) expect(await count(ev.users[i]!, 'ORDER_REMINDER')).toBe(1);
    for (const u of ev.users) expect(await count(u, 'PROFILE_REMINDER')).toBe(0);

    await runReminders(api.ctx); // same day
    expect(await count(ev.users[0]!, 'ORDER_REMINDER')).toBe(1);
    at('2026-12-02T20:00:00.000Z'); // 6 hours later, which is already 3 Dec in India
    await placeOrderFor(ev, ev.users[2]!);
    await runReminders(api.ctx);
    expect(await count(ev.users[0]!, 'ORDER_REMINDER')).toBe(2);
    expect(await count(ev.users[2]!, 'ORDER_REMINDER')).toBe(1); // ordered, so no new one
  });

  it('counts down in the last week, with the days left, and says so on gift day', async () => {
    today('2026-12-10');
    const ev = await api.drawnEvent(3);
    const u = ev.users[1]!;

    await runReminders(api.ctx);
    expect(await count(u, 'COUNTDOWN')).toBe(0); // 15 days to go

    today(`2026-12-${25 - COUNTDOWN_DAYS}`);
    await runReminders(api.ctx);
    expect(await count(u, 'COUNTDOWN')).toBe(1);
    expect((await notifications(u)).find((n) => n.type === 'COUNTDOWN')!.text).toContain('7 days');

    today('2026-12-24');
    await runReminders(api.ctx);
    expect((await notifications(u)).find((n) => n.type === 'COUNTDOWN')!.text).toContain('1 day');
    expect((await notifications(u)).find((n) => n.type === 'COUNTDOWN')!.text).not.toContain(
      '1 days',
    );

    today('2026-12-25');
    await runReminders(api.ctx);
    const gift = (await notifications(u)).find((n) => n.type === 'COUNTDOWN')!;
    expect(gift.text).toMatch(/gift day|big day/i);
    expect(gift.text).not.toMatch(/\d/);
    expect(await count(u, 'COUNTDOWN')).toBe(3);
    for (const id of ev.users) expect(await count(id, 'COUNTDOWN')).toBe(3);
  });

  it('closes an event after gift day and sends nothing more', async () => {
    today('2026-12-24');
    const ev = await api.drawnEvent(3);
    today('2026-12-26');
    const before = await typesOf(ev.users[1]!);
    await runReminders(api.ctx);
    expect((await api.repo.getEvent(ev.eventId))!.status).toBe('DONE');
    expect(await typesOf(ev.users[1]!)).toEqual(before);

    // a finished event still works as before for what is left to read (new login: 2 days passed)
    await api.relogin(ev.users[1]!);
    expect(
      (await api.call('GET', `/events/${ev.eventId}`, { token: ev.users[1]!.token })).body.status,
    ).toBe('DONE');
    expect(
      (await api.call('GET', `/events/${ev.eventId}/me/match`, { token: ev.users[1]!.token }))
        .status,
    ).toBe(200);
    // and later runs skip it
    await runReminders(api.ctx);
    expect(await typesOf(ev.users[1]!)).toEqual(before);
  });

  it('writes festive text without any names, cities or addresses, and logs only ids and counts', async () => {
    today('2026-12-20');
    api.logs.length = 0;
    const ev = await api.createEvent(3);
    await api.fillProfiles(ev.eventId, ev.users.slice(0, 2));
    await runReminders(api.ctx);
    const all = (
      await Promise.all(
        ev.users.map((u) => api.call('GET', '/me/notifications', { token: u.token })),
      )
    )
      .map((r) => r.raw)
      .join('\n');
    expect(all).not.toMatch(/Person\d|Lastname|Secret Lane|Delhi|Pune|@/);
    for (const line of api.logs) expect(line).not.toMatch(/Person\d|Lastname|Secret Lane|@|\d{10}/);
    expect(api.logs.some((l) => /^\[reminders\] sent \d+$/.test(l))).toBe(true);
  });

  it('one event failing does not stop reminders for the others', async () => {
    today('2026-12-02');
    const a = await api.createEvent(3);
    const b = await api.createEvent(3);
    const original = api.repo.listMembers.bind(api.repo);
    api.repo.listMembers = async (eventId) => {
      if (eventId === a.eventId) throw new TypeError('database hiccup');
      return original(eventId);
    };
    api.logs.length = 0;
    try {
      await runReminders(api.ctx);
    } finally {
      api.repo.listMembers = original;
    }
    expect(await count(b.users[0]!, 'PROFILE_REMINDER')).toBe(1);
    expect(await count(a.users[0]!, 'PROFILE_REMINDER')).toBe(0);
    expect(api.logs).toContain(`[error] reminders event=${a.eventId} TypeError`);
  });
});

import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { REACTIONS } from '@sss/shared';
import { createTestApi, type TestApi, type TestUser } from './harness';

let api: TestApi;
let ops: TestUser;
beforeAll(async () => {
  api = await createTestApi();
  ops = await api.login('ops@local.test');
});
afterAll(() => api.cleanup());

type Drawn = Awaited<ReturnType<TestApi['drawnEvent']>>;

/** A drawn event where `giver` has ordered for their receiver. */
async function ordered(ev: Drawn, giver: TestUser) {
  const gives = await api.whoGivesToWhom(ev.eventId, ev.users);
  const receiver = ev.users.find((u) => u.nickname === gives.get(giver.nickname!))!;
  const cat = await api.call('GET', `/events/${ev.eventId}/me/catalog`, { token: giver.token });
  const placed = await api.call('POST', `/events/${ev.eventId}/me/order`, {
    token: giver.token,
    body: { productId: cat.body.products[0].productId },
  });
  expect(placed.status).toBe(201);
  return { receiver, orderId: placed.body.orderId as string };
}

/** Moves an order forward `steps` times through the ops endpoint. */
async function advance(orderId: string, steps: number) {
  for (let i = 0; i < steps; i++) {
    const r = await api.call('POST', `/ops/orders/${orderId}/status`, {
      token: ops.token,
      body: {},
    });
    expect(r.status).toBe(200);
  }
}

const react = (ev: Drawn, user: TestUser, body: unknown) =>
  api.call('POST', `/events/${ev.eventId}/me/incoming/reaction`, { token: user.token, body });

describe('POST /events/:id/me/incoming/reaction (unboxing reaction)', () => {
  it('GET /constants lists the fixed reactions', async () => {
    const res = await api.call('GET', '/constants');
    expect(res.body.reactions).toEqual(REACTIONS);
    expect(REACTIONS.length).toBeGreaterThanOrEqual(5);
    expect(new Set(REACTIONS.map((r) => r.id)).size).toBe(REACTIONS.length);
  });

  it('happy path: the receiver reacts once after delivery; the Santa is notified and sees it', async () => {
    const ev = await api.drawnEvent(3);
    const giver = ev.users[0]!;
    const { receiver, orderId } = await ordered(ev, giver);
    await advance(orderId, 3); // PACKED, SHIPPED, DELIVERED

    const res = await react(ev, receiver, { reactionId: 'loved-it' });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      status: 'DELIVERED',
      myReaction: { id: 'loved-it', label: 'Loved it!', emoji: '😍' },
    });
    expect(Object.keys(res.body).sort()).toEqual(['date', 'myReaction', 'product', 'status']);

    // the receiver's incoming view keeps showing their own reaction
    const incoming = await api.call('GET', `/events/${ev.eventId}/me/incoming`, {
      token: receiver.token,
    });
    expect(incoming.body.myReaction).toEqual({ id: 'loved-it', label: 'Loved it!', emoji: '😍' });

    // the Santa sees the reaction on their order, with no date and nothing else
    const match = await api.call('GET', `/events/${ev.eventId}/me/match`, { token: giver.token });
    expect(match.body.myOrder.reaction).toEqual({
      id: 'loved-it',
      label: 'Loved it!',
      emoji: '😍',
    });
    expect(Object.keys(match.body.myOrder).sort()).toEqual([
      'orderId',
      'product',
      'reaction',
      'status',
      'tracker',
    ]);

    // the Santa got exactly one GIFT_REACTION notification; the receiver got none
    const santaNotes = await api.repo.listNotifications(giver.memberId!, 100);
    expect(santaNotes.filter((n) => n.type === 'GIFT_REACTION')).toHaveLength(1);
    const receiverNotes = await api.repo.listNotifications(receiver.memberId!, 100);
    expect(receiverNotes.filter((n) => n.type === 'GIFT_REACTION')).toHaveLength(0);
  });

  it('refuses a second reaction (ALREADY_REACTED) and keeps the first', async () => {
    const ev = await api.drawnEvent(3);
    const { receiver, orderId } = await ordered(ev, ev.users[1]!);
    await advance(orderId, 3);
    expect((await react(ev, receiver, { reactionId: 'so-me' })).status).toBe(200);
    const again = await react(ev, receiver, { reactionId: 'big-hug' });
    expect(again.status).toBe(409);
    expect(again.body.error.code).toBe('ALREADY_REACTED');
    expect((await api.repo.getOrder(orderId))!.reaction!.reactionId).toBe('so-me');
  });

  it('refuses before delivery (NOT_DELIVERED): no order, placed, packed and shipped', async () => {
    const ev = await api.drawnEvent(3);
    const giver = ev.users[2]!;
    const gives = await api.whoGivesToWhom(ev.eventId, ev.users);
    const receiver = ev.users.find((u) => u.nickname === gives.get(giver.nickname!))!;

    const none = await react(ev, receiver, { reactionId: 'loved-it' });
    expect(none.status).toBe(409);
    expect(none.body.error.code).toBe('NOT_DELIVERED');

    const { orderId } = await ordered(ev, giver);
    for (let step = 0; step < 3; step++) {
      const r = await react(ev, receiver, { reactionId: 'loved-it' });
      expect(r.status).toBe(409);
      expect(r.body.error.code).toBe('NOT_DELIVERED');
      await advance(orderId, 1);
    }
    expect((await react(ev, receiver, { reactionId: 'loved-it' })).status).toBe(200);
  });

  it('the Santa cannot react to the gift they sent (only their own incoming gift counts)', async () => {
    const ev = await api.drawnEvent(3);
    const giver = ev.users[0]!;
    const { orderId } = await ordered(ev, giver);
    await advance(orderId, 3);
    // The giver's own incoming gift is not delivered, so they are refused.
    const r = await react(ev, giver, { reactionId: 'loved-it' });
    expect(r.status).toBe(409);
    expect(r.body.error.code).toBe('NOT_DELIVERED');
    expect((await api.repo.getOrder(orderId))!.reaction).toBeUndefined();
  });

  it('rejects anything that is not exactly one known reactionId (VALIDATION_ERROR)', async () => {
    const ev = await api.drawnEvent(3);
    const { receiver, orderId } = await ordered(ev, ev.users[0]!);
    await advance(orderId, 3);
    for (const body of [
      {},
      { reactionId: 'nope' },
      { reactionId: 42 },
      { reactionId: 'loved-it', text: 'hi Santa, it is me' },
      { text: 'free text' },
      [],
    ]) {
      const r = await react(ev, receiver, body);
      expect(r.status, JSON.stringify(body)).toBe(400);
      expect(r.body.error.code).toBe('VALIDATION_ERROR');
    }
    expect((await api.repo.getOrder(orderId))!.reaction).toBeUndefined();
  });

  it('permissions: no token is 401, a non-member is 403', async () => {
    const ev = await api.drawnEvent(3);
    const noToken = await api.call('POST', `/events/${ev.eventId}/me/incoming/reaction`, {
      body: { reactionId: 'loved-it' },
    });
    expect(noToken.status).toBe(401);
    const stranger = await api.login();
    const r = await react(ev, stranger, { reactionId: 'loved-it' });
    expect(r.status).toBe(403);
  });

  it('the reaction reveals nothing about the Santa to the receiver, nor a date to the Santa', async () => {
    const ev = await api.drawnEvent(4);
    const giver = ev.users[3]!;
    const { receiver, orderId } = await ordered(ev, giver);
    await advance(orderId, 3);
    const res = await react(ev, receiver, { reactionId: 'thoughtful' });
    const raw = JSON.stringify(res.body);
    for (const leak of [giver.memberId!, giver.nickname!, giver.email, orderId]) {
      expect(raw).not.toContain(leak);
    }
    const match = await api.call('GET', `/events/${ev.eventId}/me/match`, { token: giver.token });
    expect(JSON.stringify(match.body.myOrder.reaction)).not.toMatch(/\d{4}-\d{2}-\d{2}/);
  });
});

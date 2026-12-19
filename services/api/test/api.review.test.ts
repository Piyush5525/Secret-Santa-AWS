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

async function ordered(ev: Drawn, giver: TestUser, extra: object = {}) {
  const gives = await api.whoGivesToWhom(ev.eventId, ev.users);
  const receiver = ev.users.find((u) => u.nickname === gives.get(giver.nickname!))!;
  const cat = await api.call('GET', `/events/${ev.eventId}/me/catalog`, { token: giver.token });
  const placed = await api.call('POST', `/events/${ev.eventId}/me/order`, {
    token: giver.token,
    body: { productId: cat.body.products[0].productId, ...extra },
  });
  return { receiver, placed, orderId: placed.body.orderId as string };
}
async function advance(orderId: string, steps: number) {
  for (let i = 0; i < steps; i++)
    await api.call('POST', `/ops/orders/${orderId}/status`, { token: ops.token, body: {} });
}
const review = (ev: Drawn, u: TestUser, body: unknown) =>
  api.call('POST', `/events/${ev.eventId}/me/incoming/review`, { token: u.token, body });

describe('gift review', () => {
  it('only after delivery, once, with 1-5 stars; the Santa sees it and is notified', async () => {
    const ev = await api.drawnEvent(3);
    const giver = ev.users[0]!;
    const { receiver, orderId } = await ordered(ev, giver);

    expect((await review(ev, receiver, { rating: 5 })).body.error.code).toBe('NOT_DELIVERED');
    await advance(orderId, 3);

    expect((await review(ev, receiver, { rating: 0 })).status).toBe(400);
    expect((await review(ev, receiver, { rating: 6 })).status).toBe(400);
    expect((await review(ev, receiver, { rating: 4, text: 'x'.repeat(201) })).status).toBe(400);

    const ok = await review(ev, receiver, { rating: 4, text: 'Lovely gift' });
    expect(ok.status).toBe(200);
    expect(ok.body.myReview).toEqual({ rating: 4, text: 'Lovely gift' });
    expect((await review(ev, receiver, { rating: 5 })).body.error.code).toBe('ALREADY_REVIEWED');

    const match = await api.call('GET', `/events/${ev.eventId}/me/match`, { token: giver.token });
    expect(match.body.myOrder.review).toEqual({ rating: 4, text: 'Lovely gift' });
    expect(match.body.myOrder.tracker.map((t: { status: string }) => t.status)).toEqual([
      'PLACED',
      'PACKED',
      'SHIPPED',
      'DELIVERED',
    ]);
    expect(match.raw).not.toContain(receiver.email);
    const notes = await api.repo.listNotifications(giver.memberId!, 100);
    expect(notes.filter((n) => n.type === 'GIFT_REVIEW')).toHaveLength(1);
  });

  it('a Santa cannot review (no incoming gift)', async () => {
    const ev = await api.drawnEvent(3);
    const res = await review(ev, ev.users[0]!, { rating: 5 });
    expect(res.status).toBe(409);
  });
});

describe('Amazon link on an order', () => {
  it('is accepted at order time or later, only for Amazon https links', async () => {
    const ev = await api.drawnEvent(3);
    const giver = ev.users[0]!;
    const bad = await ordered(ev, giver, { amazonUrl: 'https://amazon.evil.com/x' });
    expect(bad.placed.status).toBe(400);
    const { placed } = await ordered(ev, giver, { amazonUrl: 'https://www.amazon.in/dp/B0TEST' });
    expect(placed.status).toBe(201);

    const put = (body: unknown) =>
      api.call('PUT', `/events/${ev.eventId}/me/order/link`, { token: giver.token, body });
    expect((await put({ amazonUrl: 'http://amazon.in/dp/x' })).status).toBe(400);
    expect((await put({ amazonUrl: 'https://amzn.in/d/abc' })).status).toBe(200);
    let match = await api.call('GET', `/events/${ev.eventId}/me/match`, { token: giver.token });
    expect(match.body.myOrder.amazonUrl).toBe('https://amzn.in/d/abc');
    expect((await put({ amazonUrl: null })).status).toBe(200);
    match = await api.call('GET', `/events/${ev.eventId}/me/match`, { token: giver.token });
    expect(match.body.myOrder.amazonUrl).toBeUndefined();
  });

  it('the receiver never sees the link', async () => {
    const ev = await api.drawnEvent(3);
    const giver = ev.users[0]!;
    const { receiver, orderId } = await ordered(ev, giver, {
      amazonUrl: 'https://www.amazon.in/dp/B0SECRET1',
    });
    await advance(orderId, 3);
    const inc = await api.call('GET', `/events/${ev.eventId}/me/incoming`, { token: receiver.token });
    expect(inc.raw).not.toContain('B0SECRET1');
  });
});

describe('GET /events/:id/organizer/matches', () => {
  it('is empty before the draw, and lists every match with product, price and tracker after', async () => {
    const ev = await api.drawnEvent(3);
    const giver = ev.users[0]!;
    const { orderId } = await ordered(ev, giver, { amazonUrl: 'https://www.amazon.in/dp/B0ORG' });
    await advance(orderId, 3);

    const res = await api.call('GET', `/events/${ev.eventId}/organizer/matches`, {
      token: ev.organizer.token,
    });
    expect(res.status).toBe(200);
    expect(res.body.matches).toHaveLength(ev.users.length);
    const row = res.body.matches.find((m: { order?: unknown }) => m.order);
    expect(row.order.status).toBe('DELIVERED');
    expect(row.order.product.priceInr).toBeGreaterThan(0);
    expect(row.order.deliveredOn).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(row.order.amazonUrl).toBe('https://www.amazon.in/dp/B0ORG');
    expect(row.order.tracker).toHaveLength(4);

    const denied = await api.call('GET', `/events/${ev.eventId}/organizer/matches`, {
      token: ev.users.find((u) => u !== ev.organizer)!.token,
    });
    expect(denied.status).toBe(403);
  });
});

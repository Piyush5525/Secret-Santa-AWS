import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { runFulfilmentSimulator } from '../src/jobs';
import { advanceOrder } from '../src/services/orders';
import { TEASES } from '../src/services/teasers';
import { createTestApi, type TestApi, type TestUser } from './harness';

let api: TestApi;
let ops: TestUser;
beforeAll(async () => {
  api = await createTestApi();
  ops = await api.login('ops@local.test');
});
afterAll(() => api.cleanup());

type Drawn = Awaited<ReturnType<TestApi['drawnEvent']>>;

async function receiverOf(ev: Drawn, giver: TestUser) {
  const gives = await api.whoGivesToWhom(ev.eventId, ev.users);
  return ev.users.find((u) => u.nickname === gives.get(giver.nickname!))!;
}
const order = (ev: Drawn, u: TestUser, body: unknown) =>
  api.call('POST', `/events/${ev.eventId}/me/order`, { token: u.token, body });

describe('custom gift from an Amazon link', () => {
  const good = { amazonUrl: 'https://www.amazon.in/dp/B0CUSTOM01', title: 'Desk lamp', priceInr: 500, category: 'Home decor' };

  it('is accepted, shows with its price, and never appears in the catalogue', async () => {
    const ev = await api.drawnEvent(3);
    const giver = ev.users[0]!;
    const receiver = await receiverOf(ev, giver);
    const likes = (await api.call('GET', `/events/${ev.eventId}/me/match`, { token: giver.token })).body.receiver.dislikes as string[];
    const category = ['Books', 'Tech gadgets', 'Fashion', 'Beauty and skincare', 'Home decor', 'Stationery', 'Food and chocolates', 'Fitness', 'Music', 'Games', 'Plants', 'Handmade'].find((c) => !likes.includes(c))!;

    const placed = await order(ev, giver, { custom: { ...good, category } });
    expect(placed.status).toBe(201);
    const match = await api.call('GET', `/events/${ev.eventId}/me/match`, { token: giver.token });
    expect(match.body.myOrder.product).toMatchObject({ title: 'Desk lamp', priceInr: 500, category });
    expect(match.body.myOrder.amazonUrl).toBe(good.amazonUrl);

    const cat = await api.call('GET', `/events/${ev.eventId}/me/catalog`, { token: receiver.token });
    expect(JSON.stringify(cat.body)).not.toContain('Desk lamp');
    const org = await api.call('GET', `/events/${ev.eventId}/organizer/matches`, { token: ev.organizer.token });
    expect(JSON.stringify(org.body)).toContain('Desk lamp');
  });

  it('is refused when over budget, in an avoided category, not Amazon, or malformed', async () => {
    const ev = await api.drawnEvent(3);
    const giver = ev.users[0]!;
    const dislikes = (await api.call('GET', `/events/${ev.eventId}/me/match`, { token: giver.token })).body.receiver.dislikes as string[];
    expect((await order(ev, giver, { custom: { ...good, priceInr: 999999 } })).status).toBe(400);
    expect((await order(ev, giver, { custom: { ...good, priceInr: 5000 } })).body.error.code).toBe('OVER_BUDGET');
    expect((await order(ev, giver, { custom: { ...good, amazonUrl: 'https://evil.example.com/x' } })).status).toBe(400);
    expect((await order(ev, giver, { custom: { ...good, title: 'x' } })).status).toBe(400);
    expect((await order(ev, giver, { custom: { ...good, category: dislikes[0] } })).body.error.code).toBe('PRODUCT_NOT_ALLOWED');
  });
});

describe('playful teaser mails', () => {
  it('arrive at random times after ordering and stop once the gift is delivered', async () => {
    const ev = await api.drawnEvent(3);
    const giver = ev.users[0]!;
    const receiver = await receiverOf(ev, giver);
    await api.call('GET', '/me/events', { token: receiver.token }); // remembers the login email
    const cat = await api.call('GET', `/events/${ev.eventId}/me/catalog`, { token: giver.token });
    const placed = await order(ev, giver, { productId: cat.body.products[0].productId });
    const orderId = placed.body.orderId as string;
    const teasesFor = () => api.mailer.sent.filter((m) => m.to === receiver.email && TEASES.some((t) => t.subject === m.subject));

    await runFulfilmentSimulator(api.ctx);
    expect(teasesFor()).toHaveLength(0); // nothing right away

    api.clock.now = new Date(api.clock.now.getTime() + 40 * 3600_000);
    await runFulfilmentSimulator(api.ctx);
    expect(teasesFor()).toHaveLength(1);
    expect(teasesFor()[0]!.text).not.toContain(giver.nickname!);

    while ((await api.repo.getOrder(orderId))!.status !== 'DELIVERED') await advanceOrder(api.ctx, orderId); // (the clock moved past the login tokens, so no API call)
    api.clock.now = new Date(api.clock.now.getTime() + 400 * 3600_000);
    await runFulfilmentSimulator(api.ctx);
    expect(teasesFor()).toHaveLength(1); // delivered: no more
  });
});

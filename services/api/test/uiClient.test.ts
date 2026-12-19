import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApi, type Api } from '../../../apps/test-ui/src/api';
import { loadProducts, writeProductImages } from '../../../seed/catalog';
import { createHttpServer } from '../src/server';
import { createTestApi, type TestApi } from './harness';

let harness: TestApi;
let server: Server;
let baseUrl = '';

beforeAll(async () => {
  harness = await createTestApi();
  writeProductImages(loadProducts());
  server = createHttpServer(harness.ctx);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(async () => {
  await new Promise((resolve) => server.close(resolve));
  await harness.cleanup();
});

/** A person using the client: their own token holder and their own Api. */
async function person(email: string) {
  let token: string | null = null;
  const api = createApi({ baseUrl, getToken: () => token });
  expect((await api.startOtp(email)).status).toBe(200);
  const verified = await api.verifyOtp(email, harness.mailer.lastCodeFor(email));
  expect(verified.ok).toBe(true);
  token = verified.body.token;
  return { api, email };
}

describe('apps/test-ui/src/api.ts against the real server', () => {
  it('walks the whole app through the client: every method once, in a real order', async () => {
    const [a, b, c] = [
      await person('a@ui.test'),
      await person('b@ui.test'),
      await person('c@ui.test'),
    ];
    const ops = await person('ops@local.test');

    // public
    const constants = await a.api.constants();
    expect(constants.body.categories).toHaveLength(12);
    const catalog = await a.api.catalog();
    expect(catalog.body.products).toHaveLength(60);
    const image = await fetch(a.api.imageUrl(catalog.body.products[0]!.imageUrl));
    expect(image.headers.get('content-type')).toBe('image/svg+xml');

    // events and invites
    const created = await a.api.createEvent({
      name: 'Client test',
      budgetInr: 1000,
      giftDay: '2026-12-25',
    });
    expect(created.status).toBe(201);
    const eventId = created.body.eventId;
    expect((await b.api.invite(created.body.inviteCode)).body.eventName).toBe('Client test');
    expect((await b.api.join(created.body.inviteCode)).ok).toBe(true);
    expect((await c.api.join(created.body.inviteCode)).ok).toBe(true);
    expect((await a.api.myEvents()).body.events[0]!.role).toBe('ORGANIZER');
    expect((await a.api.getEvent(eventId)).body.memberCount).toBe(3);

    // profile and wishlist
    const people = [a, b, c];
    for (const [i, p] of people.entries()) {
      const profile = harness.profileFor(i);
      const saved = await p.api.putProfile(eventId, {
        ...profile,
        likes: profile.likes as string[],
        dislikes: profile.dislikes as string[],
      });
      expect(saved.status).toBe(200);
      expect((await p.api.getProfile(eventId)).body.profileDone).toBe(true);
    }
    expect((await b.api.putWishlist(eventId, ['books-01', 'music-02'])).body.products).toHaveLength(
      2,
    );

    // organizer
    const members = await a.api.organizerMembers(eventId);
    expect(members.body.members).toHaveLength(3);
    expect((await a.api.organizerStats(eventId)).body.joined).toBe(3);
    const [m1, m2] = members.body.members.map((m) => m.memberId);
    const rule = await a.api.addRule(eventId, { fromMemberId: m1!, toMemberId: m2! });
    expect(rule.status).toBe(201);
    expect((await a.api.listRules(eventId)).body.rules).toHaveLength(1);
    expect((await a.api.drawCheck(eventId)).body).toMatchObject({ ok: true });
    expect((await a.api.deleteRule(eventId, rule.body.ruleId)).ok).toBe(true);
    const drawn = await a.api.draw(eventId);
    expect(drawn.body).toMatchObject({ status: 'DRAWN', memberCount: 3 });

    // matches, gifts and orders
    for (const p of people) {
      expect((await p.api.match(eventId)).ok).toBe(true);
      const mine = await p.api.myCatalog(eventId);
      expect(mine.body.products.length).toBeGreaterThanOrEqual(3);
      expect((await p.api.suggestions(eventId)).body.ideas.length).toBeGreaterThanOrEqual(3);
      expect((await p.api.placeOrder(eventId, mine.body.products[0]!.productId)).status).toBe(201);
    }
    // Nothing is visible to a receiver until the gift is packed.
    expect((await a.api.incoming(eventId)).body).toEqual({ status: 'NONE' });

    // chat, with only fixed ids
    const question = await a.api.postMessage(eventId, 'to-my-receiver', { quickId: 'ask:what-is-your-favourite-colour' });
    expect(question.body).toMatchObject({ fromRole: 'SANTA' });
    expect((await a.api.messages(eventId, 'to-my-receiver')).body.messages).toHaveLength(1);
    expect((await a.api.postMessage(eventId, 'event', { stickerId: 'cheer-cant-wait' })).ok).toBe(
      true,
    );
    const bad = await a.api.postMessage(eventId, 'to-my-receiver', { stickerId: 'heart' } as never);
    expect(bad.status).toBe(400);
    expect(bad.body).toMatchObject({ error: { code: 'INVALID_MESSAGE' } });

    // notifications
    expect((await a.api.notifications()).body.notifications.length).toBeGreaterThan(0);
    expect((await a.api.readNotifications()).ok).toBe(true);
    expect((await a.api.notifications()).body.notifications.every((n) => n.read)).toBe(true);

    // ops and the demo helpers
    const orders = await ops.api.opsOrders();
    expect(orders.body.orders.length).toBeGreaterThanOrEqual(3);
    const mineOrder = orders.body.orders[0]!;
    expect((await ops.api.opsAdvance(mineOrder.orderId)).body.status).toBe('PACKED');
    expect((await ops.api.opsAdvance(mineOrder.orderId, 'SHIPPED')).body.status).toBe('SHIPPED');
    expect((await ops.api.devRunFulfilment()).body).toMatchObject({ job: 'fulfilment' });
    expect((await ops.api.devRunReminders(false)).body).toMatchObject({
      job: 'reminders',
      force: false,
    });
    expect((await ops.api.devRunReminders(true)).body).toMatchObject({ force: true });

    // and a regular user is refused ops and dev endpoints
    expect((await a.api.opsOrders()).status).toBe(403);
    expect((await a.api.devRunReminders(true)).status).toBe(403);
  });

  it('covers draw reset and leave on their own events', async () => {
    const [a, b, c, d] = [
      await person('a2@ui.test'),
      await person('b2@ui.test'),
      await person('c2@ui.test'),
      await person('d2@ui.test'),
    ];
    const created = await a.api.createEvent({
      name: 'Second',
      budgetInr: 500,
      giftDay: '2026-12-25',
    });
    const { eventId, inviteCode } = created.body;
    for (const p of [b, c, d]) await p.api.join(inviteCode);
    expect((await d.api.leave(eventId)).body).toEqual({ status: 'LEFT' }); // before the draw

    for (const [i, p] of [a, b, c].entries()) {
      const profile = harness.profileFor(i);
      await p.api.putProfile(eventId, {
        ...profile,
        likes: profile.likes as string[],
        dislikes: profile.dislikes as string[],
      });
    }
    expect((await a.api.draw(eventId)).ok).toBe(true);
    expect((await a.api.drawReset(eventId)).body).toEqual({ status: 'OPEN' });
    expect((await a.api.getEvent(eventId)).body.status).toBe('OPEN');
  });

  it('adds the token only when there is one', async () => {
    let seen: Array<string | undefined> = [];
    const spy = (async (url: string, init?: RequestInit) => {
      seen.push((init?.headers as Record<string, string>)?.authorization);
      return new Response('{"ok":true}', { status: 200 });
    }) as unknown as typeof fetch;
    let token: string | null = null;
    const api = createApi({ baseUrl: 'http://x', getToken: () => token, fetchImpl: spy });
    await api.constants();
    token = 'abc';
    await api.myEvents();
    token = null;
    await api.myEvents();
    expect(seen).toEqual([undefined, 'Bearer abc', undefined]);
  });

  it('never throws: network failures and non-JSON replies come back as results', async () => {
    const down = createApi({ baseUrl: 'http://127.0.0.1:1', getToken: () => null });
    const failed = await down.constants();
    expect(failed).toMatchObject({
      status: 0,
      ok: false,
      body: { error: { code: 'NETWORK_ERROR' } },
    });
    expect(failed.body).toMatchObject({
      error: { message: expect.stringContaining('http://127.0.0.1:1') },
    });

    const html = createApi({
      baseUrl: 'http://x',
      getToken: () => null,
      fetchImpl: (async () =>
        new Response('<html>oops</html>', { status: 502 })) as unknown as typeof fetch,
    });
    expect(await html.constants()).toMatchObject({
      status: 502,
      ok: false,
      body: { error: { code: 'BAD_RESPONSE' } },
    });

    const empty = createApi({
      baseUrl: 'http://x',
      getToken: () => null,
      fetchImpl: (async () => new Response(null, { status: 204 })) as unknown as typeof fetch,
    });
    expect(await empty.constants()).toMatchObject({ status: 204, ok: true, body: null });
  });

  it('returns API errors as data with the same shape the API sends', async () => {
    const anon = createApi({ baseUrl, getToken: () => null });
    const res: Awaited<ReturnType<Api['myEvents']>> = await anon.myEvents();
    expect(res).toMatchObject({
      status: 401,
      ok: false,
      body: { error: { code: 'UNAUTHORIZED' } },
    });
    expect((await anon.invite('NOSUCHCD')).body).toMatchObject({
      error: { code: 'INVALID_INVITE' },
    });
  });
});

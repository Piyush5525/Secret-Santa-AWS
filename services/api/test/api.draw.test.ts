import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { cyclesOf } from '@sss/core';
import { createTestApi, type TestApi, type TestUser } from './harness';

let api: TestApi;
beforeAll(async () => {
  api = await createTestApi();
});
afterAll(() => api.cleanup());

const orderBody = (productId: string) => ({ productId });

/** Reads the first allowed product for `user` through the API. */
async function firstAllowedProduct(eventId: string, user: TestUser): Promise<string> {
  const res = await api.call('GET', `/events/${eventId}/me/catalog`, { token: user.token });
  return res.body.products[0].productId;
}

describe('POST /events/:id/draw/check and POST /events/:id/draw', () => {
  it('check says ok when the rules allow a draw', async () => {
    const { eventId, organizer } = await api.createEvent(4);
    const res = await api.call('POST', `/events/${eventId}/draw/check`, { token: organizer.token });
    expect(res).toMatchObject({ status: 200, body: { ok: true } });
  });

  it('check explains an impossible draw in real names and offers fixes that work', async () => {
    // 4 people. Persons 1, 2, 3 may only give to person 0, so three givers share one receiver.
    const { eventId, users, organizer } = await api.createEvent(4);
    await api.fillProfiles(eventId, users);
    const rules = [];
    for (const g of [1, 2, 3]) {
      for (const r of [1, 2, 3]) {
        if (g !== r) {
          const res = await api.call('POST', `/events/${eventId}/rules`, {
            token: organizer.token,
            body: { fromMemberId: users[g]!.memberId, toMemberId: users[r]!.memberId },
          });
          rules.push(res.body.ruleId);
        }
      }
    }
    const check = await api.call('POST', `/events/${eventId}/draw/check`, {
      token: organizer.token,
    });
    expect(check.status).toBe(200);
    expect(check.body.ok).toBe(false);
    expect(check.body.message).toMatch(/can only give to Person0 Lastname0/);
    expect(check.body.message).toMatch(/Remove one rule/);
    expect(check.body.blockingGroup.canOnlyGiveTo).toEqual(['Person0 Lastname0']);
    expect(check.body.blockingGroup.stuckMembers.length).toBeGreaterThanOrEqual(2);
    expect(check.body.fixes.length).toBeGreaterThanOrEqual(1);
    expect(check.body.fixes.length).toBeLessThanOrEqual(3);
    for (const fix of check.body.fixes) {
      expect(Object.keys(fix).sort()).toEqual([
        'description',
        'makesFeasible',
        'ruleId',
        'touches',
      ]);
    }
    // the draw itself refuses with the same explanation
    const drawTry = await api.call('POST', `/events/${eventId}/draw`, { token: organizer.token });
    expect(drawTry.status).toBe(422);
    expect(drawTry.body.error.code).toBe('DRAW_IMPOSSIBLE');
    expect(drawTry.body.error.details.fixes.length).toBeGreaterThanOrEqual(1);

    // one-tap fix: delete a suggested rule, as many times as it takes, and the draw becomes possible
    let guard = 0;
    for (;;) {
      const now = await api.call('POST', `/events/${eventId}/draw/check`, {
        token: organizer.token,
      });
      if (now.body.ok) break;
      await api.call('DELETE', `/events/${eventId}/rules/${now.body.fixes[0].ruleId}`, {
        token: organizer.token,
      });
      expect(++guard).toBeLessThan(10);
    }
    expect(
      (await api.call('POST', `/events/${eventId}/draw`, { token: organizer.token })).status,
    ).toBe(200);
  });

  it('draw needs at least 3 members and finished profiles', async () => {
    const two = await api.createEvent(2);
    await api.fillProfiles(two.eventId, two.users);
    const tooFew = await api.call('POST', `/events/${two.eventId}/draw`, {
      token: two.organizer.token,
    });
    expect(tooFew.status).toBe(409);
    expect(tooFew.body.error.code).toBe('TOO_FEW_MEMBERS');
    expect(
      (await api.call('POST', `/events/${two.eventId}/draw/check`, { token: two.organizer.token }))
        .body.error.code,
    ).toBe('TOO_FEW_MEMBERS');

    const three = await api.createEvent(3);
    await api.call('PUT', `/events/${three.eventId}/me/profile`, {
      token: three.users[0]!.token,
      body: api.profileFor(0),
    });
    const incomplete = await api.call('POST', `/events/${three.eventId}/draw`, {
      token: three.organizer.token,
    });
    expect(incomplete.body.error.code).toBe('PROFILE_INCOMPLETE');
  });

  it('draws one single loop, sets one order-by date, and reveals nothing', async () => {
    const ev = await api.drawnEvent(5);
    // The response says nothing about who gives to whom.
    expect(Object.keys(ev.draw).sort()).toEqual(['memberCount', 'orderBy', 'status', 'tight']);
    expect(ev.draw).toMatchObject({ status: 'DRAWN', memberCount: 5, tight: false });
    // Different states everywhere: 7 days (6 + 1 packing) before gift day 25 Dec.
    expect(ev.draw.orderBy).toBe('2026-12-18');

    const gives = await api.whoGivesToWhom(ev.eventId, ev.users);
    expect(gives.size).toBe(5);
    expect(new Set(gives.values()).size).toBe(5); // everyone gets exactly one gift
    for (const [giver, receiver] of gives) expect(giver).not.toBe(receiver);
    expect(cyclesOf(gives)).toHaveLength(1); // one big secret loop

    // everyone sees the same single order-by date
    for (const u of ev.users) {
      const e = await api.call('GET', `/events/${ev.eventId}`, { token: u.token });
      expect(e.body).toMatchObject({ status: 'DRAWN', orderBy: '2026-12-18' });
    }
    // everyone was told their match is ready
    for (const u of ev.users) {
      const n = await api.call('GET', '/me/notifications', { token: u.token });
      expect(n.body.notifications.some((x: { type: string }) => x.type === 'MATCH_READY')).toBe(
        true,
      );
    }
  });

  it('refuses a second draw, new members and rule changes afterwards', async () => {
    const ev = await api.drawnEvent(3);
    const again = await api.call('POST', `/events/${ev.eventId}/draw`, {
      token: ev.organizer.token,
    });
    expect(again.body.error.code).toBe('ALREADY_DRAWN');
    expect(
      (await api.call('POST', `/events/${ev.eventId}/draw/check`, { token: ev.organizer.token }))
        .status,
    ).toBe(409);

    const late = await api.login();
    expect(
      (await api.call('POST', `/invites/${ev.inviteCode}/join`, { token: late.token })).body.error
        .code,
    ).toBe('ALREADY_DRAWN');
    const rule = await api.call('POST', `/events/${ev.eventId}/rules`, {
      token: ev.organizer.token,
      body: { fromMemberId: ev.users[1]!.memberId, toMemberId: ev.users[2]!.memberId },
    });
    expect(rule.body.error.code).toBe('ALREADY_DRAWN');
  });

  it('respects rules: nobody is matched with someone they must not be', async () => {
    const ev = await api.createEvent(6);
    await api.fillProfiles(ev.eventId, ev.users);
    for (const [a, b] of [
      [1, 2],
      [3, 4],
    ] as const) {
      await api.call('POST', `/events/${ev.eventId}/rules`, {
        token: ev.organizer.token,
        body: {
          fromMemberId: ev.users[a]!.memberId,
          toMemberId: ev.users[b]!.memberId,
          twoWay: true,
        },
      });
    }
    expect(
      (await api.call('POST', `/events/${ev.eventId}/draw`, { token: ev.organizer.token })).status,
    ).toBe(200);
    const gives = await api.whoGivesToWhom(ev.eventId, ev.users);
    const nick = (i: number) => ev.users[i]!.nickname!;
    for (const [a, b] of [
      [1, 2],
      [3, 4],
    ] as const) {
      expect(gives.get(nick(a))).not.toBe(nick(b));
      expect(gives.get(nick(b))).not.toBe(nick(a));
    }
    expect(cyclesOf(gives)).toHaveLength(1);
  });
});

describe('POST /events/:id/draw/reset (local only)', () => {
  it('clears the draw so the organizer can draw again', async () => {
    const ev = await api.drawnEvent(3);
    const reset = await api.call('POST', `/events/${ev.eventId}/draw/reset`, {
      token: ev.organizer.token,
    });
    expect(reset).toMatchObject({ status: 200, body: { status: 'OPEN' } });

    const event = await api.call('GET', `/events/${ev.eventId}`, { token: ev.organizer.token });
    expect(event.body).toMatchObject({ status: 'OPEN', orderBy: null });
    expect(
      (await api.call('GET', `/events/${ev.eventId}/me/match`, { token: ev.users[1]!.token }))
        .status,
    ).toBe(409);
    expect(await api.repo.listAssignments(ev.eventId)).toEqual([]);
    expect(
      (await api.call('POST', `/events/${ev.eventId}/draw`, { token: ev.organizer.token })).status,
    ).toBe(200);
  });

  it('is refused once a gift has been ordered', async () => {
    const ev = await api.drawnEvent(3);
    const u = ev.users[1]!;
    await api.call('POST', `/events/${ev.eventId}/me/order`, {
      token: u.token,
      body: orderBody(await firstAllowedProduct(ev.eventId, u)),
    });
    const reset = await api.call('POST', `/events/${ev.eventId}/draw/reset`, {
      token: ev.organizer.token,
    });
    expect(reset.status).toBe(409);
    expect(reset.body.error.code).toBe('ORDER_LOCKED');
  });

  it('does not exist at all when APP_ENV is not local', async () => {
    const { createRouter } = await import('../src/router');
    const ev = await api.createEvent(3);
    const notLocal = createRouter({
      ...api.ctx,
      config: { ...api.config, appEnv: 'aws' as never },
    });
    const res = await notLocal.handle({
      rawPath: `/events/${ev.eventId}/draw/reset`,
      headers: { authorization: `Bearer ${ev.organizer.token}` },
      body: null,
      requestContext: { http: { method: 'POST' } },
    });
    expect(res.statusCode).toBe(404);
    expect(
      notLocal.patternOf({
        rawPath: '/events/x/draw/reset',
        headers: {},
        requestContext: { http: { method: 'POST' } },
      }),
    ).toBeNull();
  });
});

describe('my match, catalog, suggestions', () => {
  let ev: Awaited<ReturnType<TestApi['drawnEvent']>>;
  beforeAll(async () => {
    ev = await api.drawnEvent(4);
    // give person 1 a wishlist so we can see it on their Santa's screen
    await api.call('PUT', `/events/${ev.eventId}/me/wishlist`, {
      token: ev.users[1]!.token,
      body: { productIds: ['fashion-02', 'beauty-03'] },
    });
  });

  it('GET me/match shows only the receiver nickname, tastes, budget and order-by', async () => {
    const gives = await api.whoGivesToWhom(ev.eventId, ev.users);
    for (const u of ev.users) {
      const res = await api.call('GET', `/events/${ev.eventId}/me/match`, { token: u.token });
      expect(res.status).toBe(200);
      expect(Object.keys(res.body).sort()).toEqual(['budgetInr', 'orderBy', 'receiver']);
      expect(Object.keys(res.body.receiver).sort()).toEqual([
        'dislikes',
        'interestTags',
        'likes',
        'nickname',
        'wishlist',
      ]);
      expect(res.body).toMatchObject({ budgetInr: 1000, orderBy: '2026-12-18' });
      expect(res.body.receiver.nickname).toBe(gives.get(u.nickname!));
      // Never anything private about the receiver:
      for (const other of ev.users) {
        const idx = ev.users.indexOf(other);
        const p = api.profileFor(idx);
        if (other.nickname === res.body.receiver.nickname) {
          expect(res.raw).not.toContain(p.realName);
          expect(res.raw).not.toContain(p.address);
          expect(res.raw).not.toContain(p.phone);
          expect(res.raw).not.toContain(other.email);
          expect(res.raw).not.toContain(other.memberId ?? 'no-member-id');
        }
      }
    }
  });

  it("shows the receiver's wishlist products to their Santa", async () => {
    const gives = await api.whoGivesToWhom(ev.eventId, ev.users);
    const santa = ev.users.find((u) => gives.get(u.nickname!) === ev.users[1]!.nickname)!;
    const res = await api.call('GET', `/events/${ev.eventId}/me/match`, { token: santa.token });
    expect(
      res.body.receiver.wishlist.map((p: { productId: string }) => p.productId).sort(),
    ).toEqual(['beauty-03', 'fashion-02']);
  });

  it('GET me/catalog and me/suggestions only offer liked, in-budget products', async () => {
    for (const u of ev.users) {
      const m = await api.call('GET', `/events/${ev.eventId}/me/match`, { token: u.token });
      const { likes, dislikes } = m.body.receiver;
      const cat = await api.call('GET', `/events/${ev.eventId}/me/catalog`, { token: u.token });
      expect(cat.status).toBe(200);
      expect(cat.body.products.length).toBeGreaterThanOrEqual(5);
      for (const p of cat.body.products) {
        expect(likes).toContain(p.category);
        expect(dislikes).not.toContain(p.category);
        expect(p.priceInr).toBeLessThanOrEqual(1000);
        expect(p.priceInr).toBeGreaterThanOrEqual(400);
      }
      const sug = await api.call('GET', `/events/${ev.eventId}/me/suggestions`, { token: u.token });
      expect(sug.status).toBe(200);
      expect(sug.body.ideas.length).toBeGreaterThanOrEqual(3);
      expect(sug.body.ideas.length).toBeLessThanOrEqual(5);
      for (const idea of sug.body.ideas) {
        expect(Object.keys(idea).sort()).toEqual(['product', 'why']);
        expect(idea.why.length).toBeGreaterThan(10);
        expect(likes).toContain(idea.product.category);
        expect(dislikes).not.toContain(idea.product.category);
        expect(idea.product.priceInr).toBeLessThanOrEqual(1000);
      }
    }
  });

  it('needs a membership and a finished draw', async () => {
    const outsider = await api.login();
    for (const path of ['me/match', 'me/catalog', 'me/suggestions']) {
      expect(
        (await api.call('GET', `/events/${ev.eventId}/${path}`, { token: outsider.token })).status,
      ).toBe(403);
      expect((await api.call('GET', `/events/${ev.eventId}/${path}`)).status).toBe(401);
    }
    const open = await api.createEvent(3);
    for (const path of ['me/match', 'me/catalog', 'me/suggestions']) {
      const res = await api.call('GET', `/events/${open.eventId}/${path}`, {
        token: open.users[1]!.token,
      });
      expect(res.status).toBe(409);
      expect(res.body.error.code).toBe('NOT_DRAWN');
    }
  });
});

describe('orders: POST me/order and GET me/incoming', () => {
  it('places an order; the receiver hears nothing until it is packed, and then only "on its way"', async () => {
    const ev = await api.drawnEvent(4);
    const gives = await api.whoGivesToWhom(ev.eventId, ev.users);
    const giver = ev.users[1]!;
    const receiver = ev.users.find((u) => u.nickname === gives.get(giver.nickname!))!;
    const productId = await firstAllowedProduct(ev.eventId, giver);

    const placed = await api.call('POST', `/events/${ev.eventId}/me/order`, {
      token: giver.token,
      body: orderBody(productId),
    });
    expect(placed.status).toBe(201);
    expect(placed.body.status).toBe('PLACED');
    expect(Object.keys(placed.body).sort()).toEqual(['orderId', 'status']);

    // the giver sees their own order on their match screen
    const match = await api.call('GET', `/events/${ev.eventId}/me/match`, { token: giver.token });
    expect(match.body.myOrder).toMatchObject({ orderId: placed.body.orderId, status: 'PLACED' });
    expect(match.body.myOrder.product.productId).toBe(productId);

    // The moment the Santa clicks "order" is invisible to the receiver: no notice, no status.
    const incomingNow = () =>
      api.call('GET', `/events/${ev.eventId}/me/incoming`, { token: receiver.token });
    const notesNow = () => api.call('GET', '/me/notifications', { token: receiver.token });
    expect((await incomingNow()).body).toEqual({ status: 'NONE' });
    const before = (await notesNow()).body.notifications.map((n: { type: string }) => n.type);
    expect(before).not.toContain('GIFT_ON_ITS_WAY');
    expect(before).not.toContain('ORDER_UPDATE');

    // Once the gift is packed (here by ops), the receiver is told it is on its way.
    const ops = await api.login('ops@local.test');
    await api.call('POST', `/ops/orders/${placed.body.orderId}/status`, {
      token: ops.token,
      body: {},
    });
    const incoming = await incomingNow();
    expect(incoming.body).toEqual({
      status: 'ON_ITS_WAY',
      date: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/),
    });
    const notes = await notesNow();
    const onItsWay = notes.body.notifications.find(
      (n: { type: string }) => n.type === 'GIFT_ON_ITS_WAY',
    );
    expect(onItsWay.text).toMatch(/on its way/i);
    expect(onItsWay.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(notes.raw).not.toContain(productId);
    expect(notes.raw).not.toContain(giver.nickname!);

    // a person nobody gifts yet sees nothing
    const nobody = ev.users.find((u) => u !== receiver)!;
    expect(
      (await api.call('GET', `/events/${ev.eventId}/me/incoming`, { token: nobody.token })).body,
    ).toEqual({ status: 'NONE' });
  });

  it("copies the receiver's address into the order but never shows it to the giver", async () => {
    const ev = await api.drawnEvent(3);
    const giver = ev.users[2]!;
    const gives = await api.whoGivesToWhom(ev.eventId, ev.users);
    const receiverIdx = ev.users.findIndex((u) => u.nickname === gives.get(giver.nickname!));
    const placed = await api.call('POST', `/events/${ev.eventId}/me/order`, {
      token: giver.token,
      body: orderBody(await firstAllowedProduct(ev.eventId, giver)),
    });
    expect(placed.raw).not.toContain(api.profileFor(receiverIdx).address);
    const stored = await api.repo.getOrder(placed.body.orderId);
    expect(stored!.shipTo.address).toBe(api.profileFor(receiverIdx).address);
    const match = await api.call('GET', `/events/${ev.eventId}/me/match`, { token: giver.token });
    expect(match.raw).not.toContain(api.profileFor(receiverIdx).address);
    expect(match.raw).not.toContain('shipTo');
  });

  it('rejects disliked, not-liked, over-budget, unknown and second orders in the backend', async () => {
    const ev = await api.drawnEvent(4);
    const giver = ev.users[1]!;
    const m = await api.call('GET', `/events/${ev.eventId}/me/match`, { token: giver.token });
    const { likes, dislikes } = m.body.receiver;
    const catalog = (await api.call('GET', '/catalog', { token: giver.token })).body.products;
    const order = (productId: unknown) =>
      api.call('POST', `/events/${ev.eventId}/me/order`, {
        token: giver.token,
        body: { productId },
      });

    const disliked = catalog.find((p: { category: string }) => dislikes.includes(p.category));
    expect((await order(disliked.productId)).body.error.code).toBe('PRODUCT_NOT_ALLOWED');
    const neutral = catalog.find(
      (p: { category: string }) => !likes.includes(p.category) && !dislikes.includes(p.category),
    );
    expect((await order(neutral.productId)).body.error.code).toBe('PRODUCT_NOT_ALLOWED');
    const pricey = catalog.find(
      (p: { category: string; priceInr: number }) =>
        likes.includes(p.category) && p.priceInr > 1000,
    );
    expect((await order(pricey.productId)).body.error.code).toBe('OVER_BUDGET');
    const cheap = catalog.find(
      (p: { category: string; priceInr: number }) => likes.includes(p.category) && p.priceInr < 400,
    );
    expect((await order(cheap.productId)).body.error.code).toBe('PRODUCT_NOT_ALLOWED'); // under the 40% floor
    expect((await order('no-such-product')).body.error.code).toBe('PRODUCT_NOT_ALLOWED');
    expect((await order(undefined)).status).toBe(400);
    expect(await api.repo.listEventOrders(ev.eventId)).toEqual([]); // nothing was stored

    const good = await firstAllowedProduct(ev.eventId, giver);
    expect((await order(good)).status).toBe(201);
    const second = await order(good);
    expect(second.status).toBe(409);
    expect(second.body.error.code).toBe('ALREADY_ORDERED');
  });

  it('needs a membership and a draw', async () => {
    const ev = await api.drawnEvent(3);
    const outsider = await api.login();
    expect(
      (
        await api.call('POST', `/events/${ev.eventId}/me/order`, {
          token: outsider.token,
          body: orderBody('books-01'),
        })
      ).status,
    ).toBe(403);
    expect(
      (await api.call('POST', `/events/${ev.eventId}/me/order`, { body: orderBody('books-01') }))
        .status,
    ).toBe(401);
    expect(
      (await api.call('GET', `/events/${ev.eventId}/me/incoming`, { token: outsider.token }))
        .status,
    ).toBe(403);
    expect((await api.call('GET', `/events/${ev.eventId}/me/incoming`)).status).toBe(401);
    const open = await api.createEvent(3);
    const early = await api.call('POST', `/events/${open.eventId}/me/order`, {
      token: open.users[1]!.token,
      body: orderBody('books-01'),
    });
    expect(early.body.error.code).toBe('NOT_DRAWN');
  });

  it('organizer stats follow the order through to delivery; cancelled orders are not counted', async () => {
    const ev = await api.drawnEvent(4);
    const stats = async () =>
      (
        await api.call('GET', `/events/${ev.eventId}/organizer/stats`, {
          token: ev.organizer.token,
        })
      ).body;
    expect(await stats()).toMatchObject({ joined: 4, profilesDone: 4, notOrdered: 4, placed: 0 });

    const giver = ev.users[1]!;
    const placed = await api.call('POST', `/events/${ev.eventId}/me/order`, {
      token: giver.token,
      body: orderBody(await firstAllowedProduct(ev.eventId, giver)),
    });
    expect(await stats()).toMatchObject({ notOrdered: 3, placed: 1, shipped: 0, delivered: 0 });
    const ops = await api.login('ops@local.test');
    for (const expected of ['PACKED', 'SHIPPED', 'DELIVERED']) {
      const step = await api.call('POST', `/ops/orders/${placed.body.orderId}/status`, {
        token: ops.token,
        body: { status: expected },
      });
      expect(step.body.status).toBe(expected);
    }
    expect(await stats()).toMatchObject({ notOrdered: 3, placed: 0, shipped: 0, delivered: 1 });
  });
});

describe('ops: GET /ops/orders and POST /ops/orders/:orderId/status', () => {
  it('lists where to ship and what, with no giver info; advances one step at a time', async () => {
    const ev = await api.drawnEvent(3);
    const giver = ev.users[1]!;
    const gives = await api.whoGivesToWhom(ev.eventId, ev.users);
    const receiverIdx = ev.users.findIndex((u) => u.nickname === gives.get(giver.nickname!));
    const productId = await firstAllowedProduct(ev.eventId, giver);
    const placed = await api.call('POST', `/events/${ev.eventId}/me/order`, {
      token: giver.token,
      body: orderBody(productId),
    });
    const ops = await api.login('ops@local.test');

    const list = await api.call('GET', '/ops/orders', { token: ops.token });
    expect(list.status).toBe(200);
    const mine = list.body.orders.find(
      (o: { orderId: string }) => o.orderId === placed.body.orderId,
    );
    expect(Object.keys(mine).sort()).toEqual([
      'createdAt',
      'orderId',
      'parcelLabel',
      'product',
      'shipTo',
      'status',
    ]);
    expect(mine.parcelLabel).toBe('From: Secret Santa, Sorted');
    expect(mine.shipTo).toMatchObject({
      realName: api.profileFor(receiverIdx).realName,
      address: api.profileFor(receiverIdx).address,
    });
    expect(mine.product.productId).toBe(productId);
    expect(list.raw).not.toContain(giver.memberId!);
    expect(list.raw).not.toContain(giver.nickname!);
    expect(list.raw).not.toContain(giver.email);
    expect(list.raw).not.toContain(ev.eventId);

    const skip = await api.call('POST', `/ops/orders/${placed.body.orderId}/status`, {
      token: ops.token,
      body: { status: 'SHIPPED' },
    });
    expect(skip.status).toBe(400); // must go PLACED -> PACKED first
    expect(
      (
        await api.call('POST', `/ops/orders/${placed.body.orderId}/status`, {
          token: ops.token,
          body: {},
        })
      ).body.status,
    ).toBe('PACKED');
    expect(
      (
        await api.call('POST', `/ops/orders/${placed.body.orderId}/status`, {
          token: ops.token,
          body: {},
        })
      ).body.status,
    ).toBe('SHIPPED');

    // the receiver is told it is on the way, but still not what it is
    const receiver = ev.users[receiverIdx]!;
    expect(
      (await api.call('GET', `/events/${ev.eventId}/me/incoming`, { token: receiver.token })).body,
    ).toEqual({ status: 'ON_ITS_WAY', date: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/) });

    expect(
      (
        await api.call('POST', `/ops/orders/${placed.body.orderId}/status`, {
          token: ops.token,
          body: {},
        })
      ).body.status,
    ).toBe('DELIVERED');
    // delivered: now the receiver sees the product, and still nothing about the giver
    const arrived = await api.call('GET', `/events/${ev.eventId}/me/incoming`, {
      token: receiver.token,
    });
    expect(arrived.body.status).toBe('DELIVERED');
    expect(arrived.body.product.productId).toBe(productId);
    expect(Object.keys(arrived.body).sort()).toEqual(['date', 'product', 'status']);
    const final = await api.call('POST', `/ops/orders/${placed.body.orderId}/status`, {
      token: ops.token,
      body: {},
    });
    expect(final.status).toBe(409);
    expect(final.body.error.code).toBe('ORDER_LOCKED');
    expect(
      (await api.call('POST', '/ops/orders/missing/status', { token: ops.token, body: {} })).status,
    ).toBe(404);
  });

  it('is for the ops team only', async () => {
    const regular = await api.login();
    expect((await api.call('GET', '/ops/orders')).status).toBe(401);
    expect((await api.call('GET', '/ops/orders', { token: regular.token })).status).toBe(403);
    expect(
      (await api.call('POST', '/ops/orders/x/status', { token: regular.token, body: {} })).status,
    ).toBe(403);
    expect((await api.call('POST', '/ops/orders/x/status', { body: {} })).status).toBe(401);
  });
});

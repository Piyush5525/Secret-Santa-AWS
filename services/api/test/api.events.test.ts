import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { CATEGORIES, CHAT_EMOJIS, CITIES as SHARED_CITIES } from '@sss/shared';
import { createTestApi, GIFT_DAY, type TestApi } from './harness';

let api: TestApi;
beforeAll(async () => {
  api = await createTestApi();
});
afterAll(() => api.cleanup());

describe('POST /auth/start and /auth/verify', () => {
  it('logs a user in with an emailed code', async () => {
    const start = await api.call('POST', '/auth/start', { body: { email: 'Hello@Example.com' } });
    expect(start).toMatchObject({ status: 200, body: { ok: true } });
    const code = api.mailer.lastCodeFor('hello@example.com');
    const verify = await api.call('POST', '/auth/verify', {
      body: { email: 'hello@example.com', code },
    });
    expect(verify.status).toBe(200);
    expect(Object.keys(verify.body).sort()).toEqual(['expiresAt', 'token']);
  });

  it('allows one code request per email every 30 seconds (429 with a clear message)', async () => {
    const email = 'cooldown@example.com';
    expect((await api.call('POST', '/auth/start', { body: { email } })).status).toBe(200);
    api.clock.now = new Date(api.clock.now.getTime() + 10_000);
    const again = await api.call('POST', '/auth/start', { body: { email } });
    expect(again.status).toBe(429);
    expect(again.body.error.code).toBe('RATE_LIMITED');
    expect(again.body.error.message).toBe('Please wait 20 seconds before asking for another code.');
    // a different email is not affected
    expect(
      (await api.call('POST', '/auth/start', { body: { email: 'other@example.com' } })).status,
    ).toBe(200);
    api.clock.now = new Date(api.clock.now.getTime() + 20_000);
    expect((await api.call('POST', '/auth/start', { body: { email } })).status).toBe(200);
  });

  it('rejects bad input and wrong codes', async () => {
    expect(
      (await api.call('POST', '/auth/start', { body: { email: 'nope' } })).body.error.code,
    ).toBe('VALIDATION_ERROR');
    expect((await api.call('POST', '/auth/start', { body: {} })).status).toBe(400);
    expect((await api.call('POST', '/auth/start', { rawBody: '{not json' })).body.error.code).toBe(
      'VALIDATION_ERROR',
    );
    expect((await api.call('POST', '/auth/start', { rawBody: 'null' })).status).toBe(400);
    expect((await api.call('POST', '/auth/verify', { body: { email: 'a@b.co' } })).status).toBe(
      400,
    );
    await api.call('POST', '/auth/start', { body: { email: 'wrong@example.com' } });
    const bad = await api.call('POST', '/auth/verify', {
      body: { email: 'wrong@example.com', code: '000000' },
    });
    expect(bad.status).toBe(401);
    expect(bad.body.error.code).toBe('UNAUTHORIZED');
  });
});

describe('GET /constants and GET /catalog', () => {
  it('constants need no login', async () => {
    const res = await api.call('GET', '/constants');
    expect(res.status).toBe(200);
    expect(res.body.categories).toEqual([...CATEGORIES]);
    expect(res.body.emojis).toHaveLength(CHAT_EMOJIS.length);
    expect(res.body.quickChatGroups.length).toBeGreaterThan(3);
    expect(res.body.chatQuestions).toBeUndefined();
    expect(res.body.cities).toHaveLength(SHARED_CITIES.length);
    expect(res.body.stickers).toHaveLength(12);
    // only "Can't wait!": no "Order placed!" or "Gift arrived!" cheer exists (see privacy tests)
    expect(res.body.eventCheers).toEqual([{ id: 'cheer-cant-wait', label: "Can't wait!" }]);
  });

  it('the catalog needs a login and returns all 60 products as DTOs', async () => {
    expect((await api.call('GET', '/catalog')).status).toBe(401);
    expect((await api.call('GET', '/catalog', { token: 'garbage' })).status).toBe(401);
    const u = await api.login();
    const res = await api.call('GET', '/catalog', { token: u.token });
    expect(res.status).toBe(200);
    expect(res.body.products).toHaveLength(60);
    expect(Object.keys(res.body.products[0]).sort()).toEqual(
      ['category', 'imageUrl', 'priceInr', 'productId', 'tags', 'title'].sort(),
    );
    expect(res.body.products[0].imageUrl).toMatch(/^\/images\/.+\.svg$/);
  });
});

describe('events and invites', () => {
  it('POST /events creates an event; the creator is the organizer with a nickname', async () => {
    const u = await api.login();
    const res = await api.call('POST', '/events', {
      token: u.token,
      body: { name: 'Office Santa', budgetInr: 1000, giftDay: GIFT_DAY },
    });
    expect(res.status).toBe(201);
    expect(res.body.inviteCode).toMatch(/^[A-HJ-NP-Z2-9]{8}$/); // no 0, O, 1, I
    expect(res.body.inviteUrl).toBe(`http://localhost:5173/?invite=${res.body.inviteCode}`);

    const mine = await api.call('GET', '/me/events', { token: u.token });
    expect(mine.body.events).toHaveLength(1);
    expect(mine.body.events[0]).toMatchObject({
      eventId: res.body.eventId,
      name: 'Office Santa',
      role: 'ORGANIZER',
      status: 'OPEN',
    });
    expect(mine.body.events[0].nickname).toMatch(/^\S+ \S+/);
  });

  it('POST /events needs a login and valid input', async () => {
    expect((await api.call('POST', '/events', { body: {} })).status).toBe(401);
    const u = await api.login();
    const bad = async (body: unknown) =>
      (await api.call('POST', '/events', { token: u.token, body })).status;
    expect(await bad({})).toBe(400);
    expect(await bad({ name: '', budgetInr: 1000, giftDay: GIFT_DAY })).toBe(400);
    expect(await bad({ name: 'x', budgetInr: 50, giftDay: GIFT_DAY })).toBe(400); // under the cheapest product
    expect(await bad({ name: 'x', budgetInr: 1000.5, giftDay: GIFT_DAY })).toBe(400);
    expect(await bad({ name: 'x', budgetInr: 1000, giftDay: '2026-12-10' })).toBe(400); // today is not the future
    expect(await bad({ name: 'x', budgetInr: 1000, giftDay: '2026-02-30' })).toBe(400);
    expect(await bad({ name: 'x', budgetInr: 1000, giftDay: '2030-12-25' })).toBe(400);
    const res = await api.call('POST', '/events', {
      token: u.token,
      body: { name: 'x', budgetInr: 1000, giftDay: 'soon' },
    });
    expect(res.body.error.details.fields).toHaveProperty('giftDay');
  });

  it('GET /invites/:code shows only the event name, budget and gift day', async () => {
    const { inviteCode } = await api.createEvent(1);
    const res = await api.call('GET', `/invites/${inviteCode.toLowerCase()}`);
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ eventName: 'Test Santa', budgetInr: 1000, giftDay: GIFT_DAY });
    const missing = await api.call('GET', '/invites/ZZZZZZZZ');
    expect(missing.status).toBe(404);
    expect(missing.body.error.code).toBe('INVALID_INVITE');
  });

  it('POST /invites/:code/join gives a unique nickname; no double joins; login needed', async () => {
    const { inviteCode, users } = await api.createEvent(4);
    const nicknames = users.map((u) => u.nickname);
    expect(new Set(nicknames).size).toBe(4);

    expect((await api.call('POST', `/invites/${inviteCode}/join`)).status).toBe(401);
    const again = await api.call('POST', `/invites/${inviteCode}/join`, { token: users[1]!.token });
    expect(again.status).toBe(409);
    expect(again.body.error.code).toBe('ALREADY_MEMBER');
    const organizerAgain = await api.call('POST', `/invites/${inviteCode}/join`, {
      token: users[0]!.token,
    });
    expect(organizerAgain.body.error.code).toBe('ALREADY_MEMBER');
    const bad = await api.call('POST', '/invites/NOSUCHCD/join', { token: users[1]!.token });
    expect(bad.body.error.code).toBe('INVALID_INVITE');
  });

  it('GET /me/events lists only my events; GET /events/:id is for members only', async () => {
    const a = await api.createEvent(2);
    const b = await api.createEvent(2);
    expect((await api.call('GET', '/me/events')).status).toBe(401);
    const mineA = await api.call('GET', '/me/events', { token: a.users[1]!.token });
    expect(mineA.body.events.map((e: { eventId: string }) => e.eventId)).toEqual([a.eventId]);
    expect(mineA.body.events[0].role).toBe('MEMBER');

    const ok = await api.call('GET', `/events/${a.eventId}`, { token: a.users[1]!.token });
    expect(ok.status).toBe(200);
    expect(ok.body).toEqual({
      eventId: a.eventId,
      name: 'Test Santa',
      budgetInr: 1000,
      giftDay: GIFT_DAY,
      orderBy: null,
      status: 'OPEN',
      memberCount: 2,
    });
    const outsider = await api.call('GET', `/events/${a.eventId}`, { token: b.users[1]!.token });
    expect(outsider.status).toBe(403);
    expect(outsider.body.error.code).toBe('FORBIDDEN');
    expect((await api.call('GET', `/events/${a.eventId}`)).status).toBe(401);
    // unknown event ids look exactly like events you are not in
    expect(
      (await api.call('GET', '/events/does-not-exist', { token: a.users[0]!.token })).status,
    ).toBe(403);
  });
});

describe('profile and wishlist', () => {
  it('PUT/GET profile round-trips my own data and marks the profile done', async () => {
    const { eventId, users } = await api.createEvent(3);
    const u = users[1]!;
    const before = await api.call('GET', `/events/${eventId}/me/profile`, { token: u.token });
    expect(before.body).toEqual({ profileDone: false, wishlist: [] });

    const put = await api.call('PUT', `/events/${eventId}/me/profile`, {
      token: u.token,
      body: api.profileFor(1),
    });
    expect(put.status).toBe(200);
    expect(put.body).toMatchObject({
      profileDone: true,
      realName: 'Person1 Lastname1',
      city: 'Delhi',
      state: 'Delhi', // chosen by the backend from the city
      pincode: '411001',
      phone: '9876543211',
    });
    const get = await api.call('GET', `/events/${eventId}/me/profile`, { token: u.token });
    expect(get.body).toEqual(put.body);

    const organizerView = await api.call('GET', `/events/${eventId}/organizer/members`, {
      token: users[0]!.token,
    });
    expect(
      organizerView.body.members.find((m: { memberId: string }) => m.memberId === u.memberId)
        .profileDone,
    ).toBe(true);
  });

  it('accepts "Other" with a state, and tidies phone numbers', async () => {
    const { eventId, users } = await api.createEvent(2);
    const res = await api.call('PUT', `/events/${eventId}/me/profile`, {
      token: users[1]!.token,
      body: { ...api.profileFor(1), city: 'Other', state: 'Goa', phone: '+91 98765-43210' },
    });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ city: 'Other', state: 'Goa', phone: '9876543210' });
  });

  it('rejects invalid profiles with field-level errors that do not echo the input', async () => {
    const { eventId, users } = await api.createEvent(2);
    const put = (body: unknown) =>
      api.call('PUT', `/events/${eventId}/me/profile`, { token: users[1]!.token, body });
    const good = api.profileFor(1);
    const fields = async (body: unknown) =>
      Object.keys((await put(body)).body.error.details.fields);

    expect(await fields({})).toEqual(
      expect.arrayContaining([
        'realName',
        'city',
        'address',
        'pincode',
        'phone',
        'likes',
        'dislikes',
      ]),
    );
    expect(await fields({ ...good, likes: good.likes.slice(0, 2) })).toEqual(['likes']);
    expect(await fields({ ...good, dislikes: good.likes })).toEqual(['dislikes']); // overlap
    expect(await fields({ ...good, likes: [good.likes[0], good.likes[0], good.likes[1]] })).toEqual(
      ['likes'],
    );
    expect(await fields({ ...good, likes: ['Books', 'Games', 'Nonsense'] })).toEqual(['likes']);
    expect(await fields({ ...good, interestTags: ['not-a-tag'] })).toEqual(['interestTags']);
    expect(await fields({ ...good, pincode: '12345' })).toEqual(['pincode']);
    expect(await fields({ ...good, phone: '12345' })).toEqual(['phone']);
    expect(await fields({ ...good, city: 'Atlantis' })).toEqual(['city']);
    expect(await fields({ ...good, city: 'Other' })).toEqual(['state']);
    const res = await put({ ...good, phone: '0000000000' });
    expect(res.raw).not.toContain('0000000000');
  });

  it('only a member can use profile endpoints', async () => {
    const { eventId, users } = await api.createEvent(2);
    const outsider = await api.login();
    for (const [method, path] of [
      ['GET', `/events/${eventId}/me/profile`],
      ['PUT', `/events/${eventId}/me/profile`],
      ['PUT', `/events/${eventId}/me/wishlist`],
    ] as const) {
      expect(
        (await api.call(method, path, { token: outsider.token, body: api.profileFor(0) })).status,
      ).toBe(403);
      expect((await api.call(method, path, { body: {} })).status).toBe(401);
    }
    expect(users).toHaveLength(2);
  });

  it('PUT wishlist saves up to 3 catalog products and replaces the old list', async () => {
    const { eventId, users } = await api.createEvent(2);
    const token = users[1]!.token;
    const put = (productIds: unknown) =>
      api.call('PUT', `/events/${eventId}/me/wishlist`, { token, body: { productIds } });

    const first = await put(['books-01', 'music-02']);
    expect(first.status).toBe(200);
    expect(first.body.products.map((p: { productId: string }) => p.productId)).toEqual([
      'books-01',
      'music-02',
    ]);
    await put(['games-03']);
    const profile = await api.call('GET', `/events/${eventId}/me/profile`, { token });
    expect(profile.body.wishlist).toEqual(['games-03']);

    expect((await put(['nope'])).body.error.code).toBe('VALIDATION_ERROR');
    expect((await put(['books-01', 'books-01'])).status).toBe(400);
    expect((await put('books-01')).status).toBe(400);
    const eleven = [
      'books',
      'tech',
      'fashion',
      'beauty',
      'decor',
      'stationery',
      'food',
      'fitness',
      'music',
      'games',
      'plants',
    ].map((s) => `${s}-01`);
    expect((await put(eleven)).status).toBe(400);
    expect((await put(eleven.slice(0, 4))).status).toBe(400);
    expect((await put(eleven.slice(0, 3))).status).toBe(200);
    expect((await put([])).status).toBe(200);
  });

  it('after the draw the name, city, state and tastes are locked', async () => {
    const { eventId, users } = await api.drawnEvent(3);
    const put = (body: unknown) =>
      api.call('PUT', `/events/${eventId}/me/profile`, { token: users[1]!.token, body });
    const good = api.profileFor(1);
    const lockedFields = async (body: unknown) => {
      const res = await put(body);
      expect(res.status).toBe(409);
      expect(res.body.error.code).toBe('ALREADY_DRAWN');
      return Object.keys(res.body.error.details.fields);
    };

    expect(await lockedFields({ ...good, realName: 'Someone Else' })).toEqual(['realName']);
    expect(await lockedFields({ ...good, city: 'Mumbai' })).toEqual(['city']);
    expect(await lockedFields({ city: 'Other', state: 'Goa' })).toEqual(['city', 'state']);
    expect(await lockedFields({ likes: ['Books', 'Games', 'Music'] })).toEqual(['likes']);
    expect(await lockedFields({ dislikes: ['Books', 'Games', 'Music'] })).toEqual(['dislikes']);
    expect(await lockedFields({ interestTags: ['yoga'] })).toEqual(['interestTags']);
    // and nothing was saved by the refused attempts
    const profile = await api.call('GET', `/events/${eventId}/me/profile`, {
      token: users[1]!.token,
    });
    expect(profile.body).toMatchObject({ realName: good.realName, city: good.city });
  });
});

describe('after the draw: delivery details stay editable until the gift ships', () => {
  async function setup() {
    const ev = await api.drawnEvent(4);
    const gives = await api.whoGivesToWhom(ev.eventId, ev.users);
    const santa = ev.users[1]!;
    const receiver = ev.users.find((u) => u.nickname === gives.get(santa.nickname!))!;
    const receiverIdx = ev.users.indexOf(receiver);
    const edit = (body: unknown) =>
      api.call('PUT', `/events/${ev.eventId}/me/profile`, { token: receiver.token, body });
    const order = async () => {
      const cat = await api.call('GET', `/events/${ev.eventId}/me/catalog`, { token: santa.token });
      return api.call('POST', `/events/${ev.eventId}/me/order`, {
        token: santa.token,
        body: { productId: cat.body.products[0].productId },
      });
    };
    return { ev, santa, receiver, receiverIdx, edit, order };
  }

  it('lets a member fix address, pincode and phone, with a partial or a full body', async () => {
    const { ev, receiver, receiverIdx, edit } = await setup();
    const res = await edit({
      address: '77 Corrected Road, Flat 2',
      pincode: '560001',
      phone: '+91 91234-56789',
    });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      address: '77 Corrected Road, Flat 2',
      pincode: '560001',
      phone: '9123456789',
      realName: api.profileFor(receiverIdx).realName, // untouched
      city: api.profileFor(receiverIdx).city,
    });
    // a full profile sent back with only the address changed is fine too
    const full = await edit({ ...api.profileFor(receiverIdx), address: '88 Another Road Nearby' });
    expect(full.status).toBe(200);
    expect(full.body.address).toBe('88 Another Road Nearby');
    const stored = await api.call('GET', `/events/${ev.eventId}/me/profile`, {
      token: receiver.token,
    });
    expect(stored.body.address).toBe('88 Another Road Nearby');
    expect(stored.body.pincode).toBe('411001'); // from the full profile
  });

  it('validates the new values like any profile', async () => {
    const { edit } = await setup();
    expect((await edit({ pincode: '12' })).body.error.details.fields).toHaveProperty('pincode');
    expect((await edit({ phone: '123' })).body.error.details.fields).toHaveProperty('phone');
    expect((await edit({ address: 'x' })).body.error.details.fields).toHaveProperty('address');
    expect((await edit({ address: 5 })).status).toBe(400);
  });

  it('updates the delivery address of a PLACED or PACKED order, in the same step', async () => {
    const { ev, santa, receiver, edit, order } = await setup();
    const placed = await order();
    expect(placed.status).toBe(201);
    const ops = await api.login('ops@local.test');
    const shipTo = async () => (await api.repo.getOrder(placed.body.orderId))!.shipTo;

    expect((await edit({ address: '10 First Fix Street' })).status).toBe(200);
    expect((await shipTo()).address).toBe('10 First Fix Street'); // PLACED order follows the change

    await api.call('POST', `/ops/orders/${placed.body.orderId}/status`, {
      token: ops.token,
      body: {},
    }); // PACKED
    expect((await edit({ address: '20 Second Fix Street', phone: '9000000001' })).status).toBe(200);
    const after = await shipTo();
    expect(after).toMatchObject({ address: '20 Second Fix Street', phone: '9000000001' });
    const list = await api.call('GET', '/ops/orders', { token: ops.token });
    expect(
      list.body.orders.find((o: { orderId: string }) => o.orderId === placed.body.orderId).shipTo
        .address,
    ).toBe('20 Second Fix Street');

    // the giver still never sees the address
    const match = await api.call('GET', `/events/${ev.eventId}/me/match`, { token: santa.token });
    expect(match.raw).not.toContain('Second Fix Street');
    expect(receiver.token).toBeTruthy();
  });

  it('is locked once a gift to that member has SHIPPED (and nothing is written)', async () => {
    const { ev, receiver, edit, order } = await setup();
    const placed = await order();
    const ops = await api.login('ops@local.test');
    for (let i = 0; i < 2; i++) {
      await api.call('POST', `/ops/orders/${placed.body.orderId}/status`, {
        token: ops.token,
        body: {},
      });
    }
    const before = (await api.repo.getOrder(placed.body.orderId))!;
    expect(before.status).toBe('SHIPPED');

    const res = await edit({ address: '99 Too Late Street' });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('ORDER_LOCKED');
    expect((await api.repo.getOrder(placed.body.orderId))!.shipTo).toEqual(before.shipTo);
    const profile = await api.call('GET', `/events/${ev.eventId}/me/profile`, {
      token: receiver.token,
    });
    expect(profile.body.address).not.toBe('99 Too Late Street');

    // delivered is locked too
    await api.call('POST', `/ops/orders/${placed.body.orderId}/status`, {
      token: ops.token,
      body: {},
    });
    expect((await edit({ address: '99 Too Late Street' })).body.error.code).toBe('ORDER_LOCKED');
  });

  it('is refused with nothing written when the order ships in the middle of the edit', async () => {
    const { receiver, receiverIdx, order } = await setup();
    const placed = await order();
    const ops = await api.login('ops@local.test');
    for (let i = 0; i < 2; i++) {
      await api.call('POST', `/ops/orders/${placed.body.orderId}/status`, {
        token: ops.token,
        body: {},
      });
    }
    // Call the repository exactly as the handler would have after reading the order as PACKED.
    const { RepoConflict } = await import('../src/ports/repository');
    const claims = await api.ctx.auth.verifyToken(receiver.token);
    const link = (await api.repo.listUserMemberships(claims.userId))[0]!;
    const info = (await api.repo.getPrivateInfo(link.memberId))!;
    await expect(
      api.repo.saveDeliveryDetails(
        link.memberId,
        { ...info, address: 'Raced Street 1' },
        placed.body.orderId,
      ),
    ).rejects.toBeInstanceOf(RepoConflict);
    expect((await api.repo.getPrivateInfo(link.memberId))!.address).toBe(
      api.profileFor(receiverIdx).address,
    );
  });

  it('works for a member nobody has ordered for yet, and needs a membership', async () => {
    const { ev, receiverIdx, edit } = await setup();
    expect(receiverIdx).toBeGreaterThan(-1);
    expect((await edit({ pincode: '110001' })).status).toBe(200);
    const outsider = await api.login();
    expect(
      (
        await api.call('PUT', `/events/${ev.eventId}/me/profile`, {
          token: outsider.token,
          body: { pincode: '110001' },
        })
      ).status,
    ).toBe(403);
  });
});

describe('organizer: members, stats and rules', () => {
  it('GET organizer/members shows real names and status, never nicknames', async () => {
    const { eventId, users } = await api.createEvent(4);
    await api.call('PUT', `/events/${eventId}/me/profile`, {
      token: users[1]!.token,
      body: api.profileFor(1),
    });
    await api.call('PUT', `/events/${eventId}/me/profile`, {
      token: users[2]!.token,
      body: api.profileFor(2),
    });

    const res = await api.call('GET', `/events/${eventId}/organizer/members`, {
      token: users[0]!.token,
    });
    expect(res.status).toBe(200);
    expect(res.body.members).toHaveLength(4);
    expect(res.body.members.map((m: { realName: string | null }) => m.realName)).toEqual([
      'Person1 Lastname1',
      'Person2 Lastname2',
      null,
      null,
    ]);
    for (const m of res.body.members) {
      expect(Object.keys(m).sort()).toEqual(['memberId', 'profileDone', 'realName', 'status']);
    }
    for (const u of users) expect(res.raw).not.toContain(u.nickname!);
    expect(res.raw).not.toContain('Secret Lane'); // no addresses
    expect(res.raw).not.toContain('Delhi'); // no cities
    expect(res.raw).not.toContain('@'); // no emails
  });

  it('organizer endpoints are for the organizer only', async () => {
    const { eventId, users } = await api.createEvent(3);
    const rule = { fromMemberId: users[1]!.memberId, toMemberId: users[2]!.memberId };
    const attempts = [
      ['GET', `/events/${eventId}/organizer/members`],
      ['GET', `/events/${eventId}/organizer/stats`],
      ['GET', `/events/${eventId}/rules`],
      ['POST', `/events/${eventId}/rules`],
      ['DELETE', `/events/${eventId}/rules/some-rule`],
      ['POST', `/events/${eventId}/draw/check`],
      ['POST', `/events/${eventId}/draw`],
      ['POST', `/events/${eventId}/draw/reset`],
    ] as const;
    for (const [method, path] of attempts) {
      const asMember = await api.call(method, path, { token: users[1]!.token, body: rule });
      expect(asMember.status, `${method} ${path}`).toBe(403);
      expect(asMember.body.error.code).toBe('FORBIDDEN');
      expect((await api.call(method, path, { body: rule })).status).toBe(401);
    }
  });

  it('GET organizer/stats counts members and profiles', async () => {
    const { eventId, users } = await api.createEvent(4);
    await api.call('PUT', `/events/${eventId}/me/profile`, {
      token: users[2]!.token,
      body: api.profileFor(2),
    });
    const res = await api.call('GET', `/events/${eventId}/organizer/stats`, {
      token: users[0]!.token,
    });
    expect(res.body).toEqual({
      joined: 4,
      profilesDone: 1,
      notOrdered: 0,
      placed: 0,
      shipped: 0,
      delivered: 0,
    });
  });

  it('rules: add, list with real names, reject duplicates and strangers, delete', async () => {
    const { eventId, users } = await api.createEvent(4);
    await api.fillProfiles(eventId, users);
    const org = users[0]!.token;
    const add = (body: unknown) =>
      api.call('POST', `/events/${eventId}/rules`, { token: org, body });

    const created = await add({
      fromMemberId: users[1]!.memberId,
      toMemberId: users[2]!.memberId,
      twoWay: true,
    });
    expect(created.status).toBe(201);
    expect(created.body).toMatchObject({
      fromName: 'Person1 Lastname1',
      toName: 'Person2 Lastname2',
      twoWay: true,
    });

    const list = await api.call('GET', `/events/${eventId}/rules`, { token: org });
    expect(list.body.rules).toEqual([created.body]);

    expect(
      (await add({ fromMemberId: users[1]!.memberId, toMemberId: users[2]!.memberId })).status,
    ).toBe(400); // duplicate
    expect(
      (await add({ fromMemberId: users[2]!.memberId, toMemberId: users[1]!.memberId })).status,
    ).toBe(400); // covered by two-way
    expect(
      (await add({ fromMemberId: users[1]!.memberId, toMemberId: users[1]!.memberId })).status,
    ).toBe(400);
    expect((await add({ fromMemberId: users[1]!.memberId, toMemberId: 'stranger' })).status).toBe(
      400,
    );
    expect((await add({})).status).toBe(400);

    expect(
      (await api.call('DELETE', `/events/${eventId}/rules/${created.body.ruleId}`, { token: org }))
        .status,
    ).toBe(200);
    expect(
      (await api.call('DELETE', `/events/${eventId}/rules/${created.body.ruleId}`, { token: org }))
        .status,
    ).toBe(404);
    expect((await api.call('GET', `/events/${eventId}/rules`, { token: org })).body.rules).toEqual(
      [],
    );
  });
});

import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { CITIES, validateProfile } from '@sss/shared';
import { loadProducts } from '../../../seed/catalog';
import {
  DEMO_FRIENDS,
  DEMO_INVITE,
  demoEmail,
  describeDemo,
  seedDemo,
  type DemoResult,
} from '../../../seed/demo';
import { createTestApi, type TestApi } from './harness';

let api: TestApi;
let demo: DemoResult;

beforeAll(async () => {
  api = await createTestApi();
  demo = await seedDemo(api.repo, {
    tokenSecret: api.config.tokenSecret,
    now: () => api.clock.now,
  });
});
afterAll(() => api.cleanup());

const asFriend = (first: string) => api.login(`${first}@demo.test`);

describe('the demo seed', () => {
  it('creates one event with six friends in six different cities, all with finished profiles', async () => {
    expect(demo.created).toBe(true);
    expect(demo.inviteCode).toBe(DEMO_INVITE);
    expect(demo.friends).toHaveLength(6);
    expect(new Set(DEMO_FRIENDS.map((f) => f.city)).size).toBe(6);
    expect(
      new Set(DEMO_FRIENDS.map((f) => CITIES.find((c) => c.name === f.city)!.state)).size,
    ).toBe(6);

    const members = await api.repo.listMembers(demo.eventId);
    expect(members).toHaveLength(6);
    expect(members.every((m) => m.profileDone && m.status === 'ACTIVE')).toBe(true);
    expect(members.filter((m) => m.role === 'ORGANIZER')).toHaveLength(1);
    expect(new Set(members.map((m) => m.nickname)).size).toBe(6);
    const event = (await api.repo.getEvent(demo.eventId))!;
    expect(event).toMatchObject({
      status: 'OPEN',
      budgetInr: 1000,
      inviteCode: 'SANTA234',
      orderBy: null,
    });
    expect(event.giftDay).toBe('2026-12-20'); // ten days after the (fixed) test clock
  });

  it('only uses data that real users could enter (it passes the same validation)', () => {
    const catalog = new Set(loadProducts().map((p) => p.productId));
    for (const f of DEMO_FRIENDS) {
      const city = CITIES.find((c) => c.name === f.city)!;
      expect(() =>
        validateProfile({
          realName: f.name,
          city: f.city,
          address: f.address,
          pincode: f.pincode,
          phone: f.phone,
          likes: f.likes,
          dislikes: f.dislikes,
          interestTags: f.tags,
        }),
      ).not.toThrow();
      expect(city.state).toBeTruthy();
      for (const id of f.wishlist) expect(catalog.has(id), id).toBe(true);
    }
    expect(new Set(DEMO_FRIENDS.map((f) => f.phone)).size).toBe(6);
  });

  it('running it again does not make a second event', async () => {
    const again = await seedDemo(api.repo, {
      tokenSecret: api.config.tokenSecret,
      now: () => api.clock.now,
    });
    expect(again.created).toBe(false);
    expect(again.eventId).toBe(demo.eventId);
    expect(again.friends.map((f) => f.nickname)).toEqual(demo.friends.map((f) => f.nickname));
    expect(await api.repo.listMembers(demo.eventId)).toHaveLength(6);
    expect(describeDemo(again)).toContain('already exists');
    expect(describeDemo(demo)).toContain('ready to draw');
    expect(describeDemo(demo)).toContain('riya@demo.test');
  });

  it('lets each friend log in with their email and finds them already in the event', async () => {
    for (const f of DEMO_FRIENDS) {
      const user = await asFriend(f.first);
      const mine = await api.call('GET', '/me/events', { token: user.token });
      expect(mine.body.events).toHaveLength(1);
      expect(mine.body.events[0]).toMatchObject({
        eventId: demo.eventId,
        role: f.first === 'riya' ? 'ORGANIZER' : 'MEMBER',
        status: 'OPEN',
        nickname: demo.friends.find((x) => x.email === demoEmail(f))!.nickname,
      });
      const profile = await api.call('GET', `/events/${demo.eventId}/me/profile`, {
        token: user.token,
      });
      expect(profile.body).toMatchObject({ profileDone: true, realName: f.name, city: f.city });
    }
    // the invite link works too
    expect((await api.call('GET', `/invites/${DEMO_INVITE}`)).body).toMatchObject({
      eventName: 'Friends Santa (demo)',
      budgetInr: 1000,
    });
  });

  it('is ready to draw: the organizer presses Draw and everyone gets a match, ideas and can order', async () => {
    const riya = await asFriend('riya');
    const check = await api.call('POST', `/events/${demo.eventId}/draw/check`, {
      token: riya.token,
    });
    expect(check.body).toEqual({ ok: true });
    const members = await api.call('GET', `/events/${demo.eventId}/organizer/members`, {
      token: riya.token,
    });
    expect(members.body.members.map((m: { realName: string }) => m.realName).sort()).toEqual(
      DEMO_FRIENDS.map((f) => f.name).sort(),
    );

    const drawn = await api.call('POST', `/events/${demo.eventId}/draw`, { token: riya.token });
    expect(drawn.status).toBe(200);
    expect(drawn.body).toMatchObject({ status: 'DRAWN', memberCount: 6, tight: false });
    expect(drawn.body.orderBy).toBe('2026-12-13'); // 6 + 1 days before 20 Dec (all different states)

    const seenWishlistItems: string[] = [];
    for (const f of DEMO_FRIENDS) {
      const user = await asFriend(f.first);
      const match = await api.call('GET', `/events/${demo.eventId}/me/match`, {
        token: user.token,
      });
      expect(match.status).toBe(200);
      seenWishlistItems.push(
        ...match.body.receiver.wishlist.map((p: { productId: string }) => p.productId),
      );
      const catalog = await api.call('GET', `/events/${demo.eventId}/me/catalog`, {
        token: user.token,
      });
      expect(catalog.body.products.length).toBeGreaterThanOrEqual(5);
      const ideas = await api.call('GET', `/events/${demo.eventId}/me/suggestions`, {
        token: user.token,
      });
      expect(ideas.body.ideas.length).toBeGreaterThanOrEqual(3);
      const order = await api.call('POST', `/events/${demo.eventId}/me/order`, {
        token: user.token,
        body: { productId: catalog.body.products[0].productId },
      });
      expect(order.status).toBe(201);
    }
    // the wishlists from the seed reach the right Santas
    expect(seenWishlistItems.sort()).toEqual(['beauty-03', 'music-02', 'tech-02']);
  });
});

import { QUICK_CHATS } from '@sss/shared';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createTestApi, type TestApi, type TestUser } from './harness';

let api: TestApi;
beforeAll(async () => {
  api = await createTestApi();
});
afterAll(() => api.cleanup());

/**
 * The organizer's member list contains opaque memberIds (needed to write rules). Nothing a member
 * can see may contain anyone else's memberId or userId, so that list can never be linked to a match,
 * a chat, a notification or a delivery.
 */
describe("member-facing responses never contain another member's memberId or userId", () => {
  it('holds for every member, across every member-facing endpoint, after orders, chats and deliveries', async () => {
    const ev = await api.drawnEvent(5);
    const ops = await api.login('ops@local.test');
    const seen: Array<{ viewer: TestUser; where: string; raw: string }> = [];
    const record = (viewer: TestUser, where: string, res: { raw: string }) =>
      seen.push({ viewer, where, raw: res.raw });

    // Everyone orders, chats, and some gifts are shipped or delivered.
    const orders: string[] = [];
    for (const u of ev.users) {
      const cat = await api.call('GET', `/events/${ev.eventId}/me/catalog`, { token: u.token });
      const placed = await api.call('POST', `/events/${ev.eventId}/me/order`, {
        token: u.token,
        body: { productId: cat.body.products[0].productId },
      });
      record(u, 'POST me/order', placed);
      orders.push(placed.body.orderId);
      record(
        u,
        'POST to-my-receiver',
        await api.call('POST', `/events/${ev.eventId}/threads/to-my-receiver/messages`, {
          token: u.token,
          body: { emojiId: 'heart' },
        }),
      );
      record(
        u,
        'POST event chat',
        await api.call('POST', `/events/${ev.eventId}/threads/event/messages`, {
          token: u.token,
          body: { stickerId: 'cheer-cant-wait' },
        }),
      );
    }
    for (const u of ev.users) {
      record(
        u,
        'POST to-my-santa',
        await api.call('POST', `/events/${ev.eventId}/threads/to-my-santa/messages`, {
          token: u.token,
          body: { quickId: QUICK_CHATS[0]!.id },
        }),
      );
    }
    for (const [i, orderId] of orders.entries()) {
      const steps = i % 3 === 0 ? 3 : i % 3 === 1 ? 2 : 0; // delivered, shipped, untouched
      for (let s = 0; s < steps; s++) {
        await api.call('POST', `/ops/orders/${orderId}/status`, { token: ops.token, body: {} });
      }
    }

    // Read every member-facing endpoint as every member.
    for (const u of ev.users) {
      const get = async (where: string, path: string) =>
        record(u, where, await api.call('GET', path, { token: u.token }));
      const e = `/events/${ev.eventId}`;
      await get('catalog', '/catalog');
      await get('me/events', '/me/events');
      await get('event', e);
      await get('me/profile', `${e}/me/profile`);
      await get('me/match', `${e}/me/match`);
      await get('me/catalog', `${e}/me/catalog`);
      await get('me/suggestions', `${e}/me/suggestions`);
      await get('me/incoming', `${e}/me/incoming`);
      await get('to-my-receiver', `${e}/threads/to-my-receiver/messages`);
      await get('to-my-santa', `${e}/threads/to-my-santa/messages`);
      await get('event chat', `${e}/threads/event/messages`);
      await get('notifications', '/me/notifications');
    }
    expect(seen.length).toBeGreaterThan(5 * 12);

    // Every id that could identify a person or link two people.
    const people = await Promise.all(
      ev.users.map(async (u) => ({
        user: u,
        memberId: u.memberId!,
        userId: (await api.ctx.auth.verifyToken(u.token)).userId,
      })),
    );
    const threadIds = (await api.repo.listAssignments(ev.eventId)).map((a) => a.threadId);
    const ownerOf = (id: string) => people.find((p) => p.memberId === id || p.userId === id)?.user;

    for (const { viewer, where, raw } of seen) {
      for (const p of people) {
        if (p.user === viewer) continue;
        expect(raw, `${where} (as ${viewer.nickname}) leaked a memberId`).not.toContain(p.memberId);
        expect(raw, `${where} (as ${viewer.nickname}) leaked a userId`).not.toContain(p.userId);
        expect(raw, `${where} leaked an email`).not.toContain(p.user.email);
      }
      for (const t of threadIds) expect(raw, `${where} leaked a thread id`).not.toContain(t);
    }
    expect(ownerOf('nobody')).toBeUndefined();
  });

  it("the organizer's list is the only place memberIds appear, and it shows no nicknames", async () => {
    const ev = await api.drawnEvent(4);
    const res = await api.call('GET', `/events/${ev.eventId}/organizer/members`, {
      token: ev.organizer.token,
    });
    const ids = res.body.members.map((m: { memberId: string }) => m.memberId).sort();
    expect(ids).toEqual(ev.users.map((u) => u.memberId!).sort());
    for (const u of ev.users) expect(res.raw).not.toContain(u.nickname!);

    // As a member, the organizer sees their own match without any memberId in it.
    const match = await api.call('GET', `/events/${ev.eventId}/me/match`, {
      token: ev.organizer.token,
    });
    for (const id of ids) expect(match.raw).not.toContain(id);
  });
});

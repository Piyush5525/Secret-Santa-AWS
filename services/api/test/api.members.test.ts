import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { cyclesOf } from '@sss/core';
import { CHAT_EMOJIS, EVENT_CHEERS, QUICK_CHATS, STICKERS } from '@sss/shared';
import { createTestApi, type TestApi, type TestUser } from './harness';

let api: TestApi;
beforeAll(async () => {
  api = await createTestApi();
});
afterAll(() => api.cleanup());

const quick = QUICK_CHATS[0]!.id;
const emoji = CHAT_EMOJIS[0]!.id;

async function firstAllowedProduct(eventId: string, user: TestUser): Promise<string> {
  const res = await api.call('GET', `/events/${eventId}/me/catalog`, { token: user.token });
  return res.body.products[0].productId;
}

async function notificationTexts(user: TestUser): Promise<string[]> {
  const res = await api.call('GET', '/me/notifications', { token: user.token });
  return res.body.notifications.map((n: { text: string }) => n.text);
}

/** For a drawn event: the user each user gives to, and the user who gives to each user. */
async function relations(eventId: string, users: TestUser[]) {
  const gives = await api.whoGivesToWhom(eventId, users);
  const byNick = new Map(users.map((u) => [u.nickname!, u]));
  const receiverOf = (u: TestUser) => byNick.get(gives.get(u.nickname!)!)!;
  const giverTo = (u: TestUser) => users.find((x) => receiverOf(x) === u)!;
  return { gives, receiverOf, giverTo };
}

describe('POST /events/:id/me/leave', () => {
  it('before the draw: the member simply leaves', async () => {
    const ev = await api.createEvent(4);
    const u = ev.users[2]!;
    const res = await api.call('POST', `/events/${ev.eventId}/me/leave`, { token: u.token });
    expect(res).toMatchObject({ status: 200, body: { status: 'LEFT' } });

    expect((await api.call('GET', '/me/events', { token: u.token })).body.events).toEqual([]);
    expect((await api.call('GET', `/events/${ev.eventId}`, { token: u.token })).status).toBe(403);
    const stats = await api.call('GET', `/events/${ev.eventId}/organizer/stats`, {
      token: ev.organizer.token,
    });
    expect(stats.body.joined).toBe(3);
    const members = await api.call('GET', `/events/${ev.eventId}/organizer/members`, {
      token: ev.organizer.token,
    });
    expect(
      members.body.members.filter((m: { status: string }) => m.status === 'LEFT'),
    ).toHaveLength(1);
    // they cannot leave twice, and a stranger cannot leave
    expect(
      (await api.call('POST', `/events/${ev.eventId}/me/leave`, { token: u.token })).status,
    ).toBe(403);
    expect((await api.call('POST', `/events/${ev.eventId}/me/leave`)).status).toBe(401);
  });

  it('the organizer can never leave, before or after the draw', async () => {
    const before = await api.createEvent(3);
    const a = await api.call('POST', `/events/${before.eventId}/me/leave`, {
      token: before.organizer.token,
    });
    expect(a.status).toBe(403);
    expect(a.body.error.code).toBe('FORBIDDEN');
    const after = await api.drawnEvent(3);
    expect(
      (
        await api.call('POST', `/events/${after.eventId}/me/leave`, {
          token: after.organizer.token,
        })
      ).status,
    ).toBe(403);
  });

  it('after the draw: the loop is repaired and usually only one giver gets a new person', async () => {
    const ev = await api.drawnEvent(6);
    const leaver = ev.users[3]!;
    const rel = await relations(ev.eventId, ev.users);
    const santaOfLeaver = rel.giverTo(leaver);
    const before = new Map(ev.users.map((u) => [u, notificationTexts(u)] as const));
    const beforeCounts = new Map<TestUser, number>();
    for (const [u, p] of before) beforeCounts.set(u, (await p).length);

    const res = await api.call('POST', `/events/${ev.eventId}/me/leave`, { token: leaver.token });
    expect(res.status).toBe(200);

    const remaining = ev.users.filter((u) => u !== leaver);
    const gives = await api.whoGivesToWhom(ev.eventId, remaining);
    expect(gives.size).toBe(5);
    expect(new Set(gives.values()).size).toBe(5);
    expect([...gives.values()]).not.toContain(leaver.nickname);
    expect(cyclesOf(gives)).toHaveLength(1); // still one big secret loop

    // exactly one person (the leaver's Santa) was told their match changed; nobody else
    let changed = 0;
    for (const u of remaining) {
      const texts = await notificationTexts(u);
      const fresh = texts.length - beforeCounts.get(u)!;
      if (fresh > 0) {
        changed++;
        expect(u).toBe(santaOfLeaver);
        expect(texts[0]).toMatch(/match has changed|someone new to gift/i);
      }
    }
    expect(changed).toBe(1);

    // the leaver is gone for good
    expect(
      (await api.call('GET', `/events/${ev.eventId}/me/match`, { token: leaver.token })).status,
    ).toBe(403);
    const stats = await api.call('GET', `/events/${ev.eventId}/organizer/stats`, {
      token: ev.organizer.token,
    });
    expect(stats.body.joined).toBe(5);
  });

  it('cancels the unshipped orders of the leaver and of their Santa, and tells the receiver "re-sent"', async () => {
    const ev = await api.drawnEvent(5);
    const leaver = ev.users[2]!;
    const rel = await relations(ev.eventId, ev.users);
    const santa = rel.giverTo(leaver);
    const receiverOfLeaver = rel.receiverOf(leaver);

    // the Santa ordered for the leaver, and the leaver ordered for their receiver
    const santaOrder = await api.call('POST', `/events/${ev.eventId}/me/order`, {
      token: santa.token,
      body: { productId: await firstAllowedProduct(ev.eventId, santa) },
    });
    const leaverOrder = await api.call('POST', `/events/${ev.eventId}/me/order`, {
      token: leaver.token,
      body: { productId: await firstAllowedProduct(ev.eventId, leaver) },
    });
    expect([santaOrder.status, leaverOrder.status]).toEqual([201, 201]);

    expect(
      (await api.call('POST', `/events/${ev.eventId}/me/leave`, { token: leaver.token })).status,
    ).toBe(200);

    expect((await api.repo.getOrder(santaOrder.body.orderId))!.status).toBe('CANCELLED');
    expect((await api.repo.getOrder(leaverOrder.body.orderId))!.status).toBe('CANCELLED');
    // the cancelled orders are not in the ops list or the organizer's counts
    const ops = await api.login('ops@local.test');
    const list = await api.call('GET', '/ops/orders', { token: ops.token });
    const ids = list.body.orders.map((o: { orderId: string }) => o.orderId);
    expect(ids).not.toContain(santaOrder.body.orderId);
    expect(ids).not.toContain(leaverOrder.body.orderId);
    const stats = await api.call('GET', `/events/${ev.eventId}/organizer/stats`, {
      token: ev.organizer.token,
    });
    expect(stats.body).toMatchObject({ placed: 0, shipped: 0, delivered: 0 });

    // the receiver is told only that the gift is being re-sent
    expect((await notificationTexts(receiverOfLeaver))[0]).toBe('Your gift is being re-sent.');
    expect(
      (
        await api.call('GET', `/events/${ev.eventId}/me/incoming`, {
          token: receiverOfLeaver.token,
        })
      ).body,
    ).toEqual({ status: 'NONE' });

    // the Santa has a new receiver and can order again
    const match = await api.call('GET', `/events/${ev.eventId}/me/match`, { token: santa.token });
    expect(match.status).toBe(200);
    expect(match.body.myOrder).toBeUndefined();
    const again = await api.call('POST', `/events/${ev.eventId}/me/order`, {
      token: santa.token,
      body: { productId: await firstAllowedProduct(ev.eventId, santa) },
    });
    expect(again.status).toBe(201);
  });

  it("keeps a shipped gift: the receiver gets no second Santa and the leaver's Santa is freed", async () => {
    const ev = await api.drawnEvent(5);
    const leaver = ev.users[2]!;
    const rel = await relations(ev.eventId, ev.users);
    const santa = rel.giverTo(leaver);
    const receiver = rel.receiverOf(leaver);

    const order = await api.call('POST', `/events/${ev.eventId}/me/order`, {
      token: leaver.token,
      body: { productId: await firstAllowedProduct(ev.eventId, leaver) },
    });
    const ops = await api.login('ops@local.test');
    for (let i = 0; i < 2; i++)
      await api.call('POST', `/ops/orders/${order.body.orderId}/status`, {
        token: ops.token,
        body: {},
      });
    expect((await api.repo.getOrder(order.body.orderId))!.status).toBe('SHIPPED');

    const counts = new Map<TestUser, number>();
    for (const u of ev.users) counts.set(u, (await notificationTexts(u)).length);
    expect(
      (await api.call('POST', `/events/${ev.eventId}/me/leave`, { token: leaver.token })).status,
    ).toBe(200);

    // the shipped order is untouched, and the receiver still has it coming
    expect((await api.repo.getOrder(order.body.orderId))!.status).toBe('SHIPPED');
    expect(
      (await api.call('GET', `/events/${ev.eventId}/me/incoming`, { token: receiver.token })).body,
    ).toEqual({ status: 'ON_ITS_WAY', date: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/) });

    // the Santa gets exactly one notice and no new receiver
    expect((await notificationTexts(santa))[0]).toBe(
      'Your match left the event, no gift needed from you.',
    );
    expect(
      (await api.call('GET', `/events/${ev.eventId}/me/match`, { token: santa.token })).status,
    ).toBe(409);
    expect(
      (await api.call('GET', `/events/${ev.eventId}/me/catalog`, { token: santa.token })).status,
    ).toBe(409);
    // nobody else was told anything
    for (const u of ev.users) {
      if (u === leaver) continue;
      const delta = (await notificationTexts(u)).length - counts.get(u)!;
      expect(delta, u.nickname).toBe(u === santa ? 1 : 0);
    }
    // and nobody was given the receiver as a second gift
    const stillGiving = await api.whoGivesToWhom(
      ev.eventId,
      ev.users.filter((u) => u !== leaver),
    );
    expect([...stillGiving.values()]).not.toContain(receiver.nickname);
  });

  describe('a gift to me has already shipped', () => {
    /** A drawn event of 5, a Santa who ordered for `leaver`, and the order moved `steps` forward. */
    async function setup(steps: number) {
      const ev = await api.drawnEvent(5);
      const leaver = ev.users[2]!;
      const rel = await relations(ev.eventId, ev.users);
      const santa = rel.giverTo(leaver);
      const order = await api.call('POST', `/events/${ev.eventId}/me/order`, {
        token: santa.token,
        body: { productId: await firstAllowedProduct(ev.eventId, santa) },
      });
      const ops = await api.login('ops@local.test');
      for (let i = 0; i < steps; i++) {
        await api.call('POST', `/ops/orders/${order.body.orderId}/status`, {
          token: ops.token,
          body: {},
        });
      }
      return { ev, leaver, santa, orderId: order.body.orderId as string, rel };
    }

    for (const [steps, status] of [
      [2, 'SHIPPED'],
      [3, 'DELIVERED'],
    ] as const) {
      it(`blocks leaving once it is ${status} (ORDER_LOCKED), and nothing changes`, async () => {
        const { ev, leaver, santa, orderId } = await setup(steps);
        expect((await api.repo.getOrder(orderId))!.status).toBe(status);
        const before = await api.whoGivesToWhom(ev.eventId, ev.users);

        const res = await api.call('POST', `/events/${ev.eventId}/me/leave`, {
          token: leaver.token,
        });
        expect(res.status).toBe(409);
        expect(res.body.error.code).toBe('ORDER_LOCKED');
        expect(res.body.error.message).toBe(
          "A gift is already on its way to you, so you can't leave now.",
        );

        // still a member, the loop is unchanged, the gift is untouched, nobody was notified
        expect(
          (await api.call('GET', `/events/${ev.eventId}/me/match`, { token: leaver.token })).status,
        ).toBe(200);
        expect(await api.whoGivesToWhom(ev.eventId, ev.users)).toEqual(before);
        expect((await api.repo.getOrder(orderId))!.status).toBe(status);
        const members = await api.call('GET', `/events/${ev.eventId}/organizer/members`, {
          token: ev.organizer.token,
        });
        expect(members.body.members.filter((m: { status: string }) => m.status === 'LEFT')).toEqual(
          [],
        );
        expect((await notificationTexts(santa)).join(' ')).not.toMatch(
          /match left|match has changed/i,
        );
      });
    }

    it('still allows leaving while the gift is only placed or packed (and cancels it)', async () => {
      for (const steps of [0, 1]) {
        const { ev, leaver, orderId } = await setup(steps);
        const res = await api.call('POST', `/events/${ev.eventId}/me/leave`, {
          token: leaver.token,
        });
        expect(res.status, `steps ${steps}`).toBe(200);
        expect((await api.repo.getOrder(orderId))!.status).toBe('CANCELLED');
      }
    });

    it('does not stop someone whose OWN gift has shipped (their receiver keeps it)', async () => {
      const ev = await api.drawnEvent(5);
      const leaver = ev.users[2]!;
      const rel = await relations(ev.eventId, ev.users);
      const order = await api.call('POST', `/events/${ev.eventId}/me/order`, {
        token: leaver.token,
        body: { productId: await firstAllowedProduct(ev.eventId, leaver) },
      });
      const ops = await api.login('ops@local.test');
      for (let i = 0; i < 2; i++) {
        await api.call('POST', `/ops/orders/${order.body.orderId}/status`, {
          token: ops.token,
          body: {},
        });
      }
      expect(
        (await api.call('POST', `/events/${ev.eventId}/me/leave`, { token: leaver.token })).status,
      ).toBe(200);
      expect((await api.repo.getOrder(order.body.orderId))!.status).toBe('SHIPPED');
      expect(rel.receiverOf(leaver)).toBeTruthy();
    });

    it('does not apply before the draw (there are no orders yet)', async () => {
      const ev = await api.createEvent(4);
      expect(
        (await api.call('POST', `/events/${ev.eventId}/me/leave`, { token: ev.users[2]!.token }))
          .status,
      ).toBe(200);
    });
  });

  it('refuses to leave when fewer than 3 people would remain (nothing changes)', async () => {
    const ev = await api.drawnEvent(3);
    const res = await api.call('POST', `/events/${ev.eventId}/me/leave`, {
      token: ev.users[1]!.token,
    });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('REPAIR_REQUIRES_REDRAW');
    expect(
      (await api.call('GET', `/events/${ev.eventId}/me/match`, { token: ev.users[1]!.token }))
        .status,
    ).toBe(200);
  });
});

describe('chat: GET/POST /events/:id/threads/:thread/messages', () => {
  it('the Santa sends quick chats and text, the receiver reacts, and nobody learns who is who', async () => {
    const ev = await api.drawnEvent(4);
    const rel = await relations(ev.eventId, ev.users);
    const santa = ev.users[1]!;
    const receiver = rel.receiverOf(santa);
    const base = `/events/${ev.eventId}/threads`;

    const said = await api.call('POST', `${base}/to-my-receiver/messages`, {
      token: santa.token,
      body: { quickId: quick },
    });
    expect(said.status).toBe(201);
    expect(said.body).toMatchObject({ fromRole: 'SANTA', quickId: quick });
    expect(Object.keys(said.body).sort()).toEqual(['date', 'fromRole', 'msgId', 'quickId']);
    expect(said.body.date).toMatch(/^\d{4}-\d{2}-\d{2}$/); // the day only, never a time

    const typed = await api.call('POST', `${base}/to-my-receiver/messages`, {
      token: santa.token,
      body: { text: 'Guess who I am?' },
    });
    expect(typed.status).toBe(201);

    const seen = await api.call('GET', `${base}/to-my-santa/messages`, { token: receiver.token });
    expect(seen.body.messages).toHaveLength(2);
    const target = seen.body.messages[0].msgId;

    const react = await api.call('POST', `${base}/to-my-santa/messages`, {
      token: receiver.token,
      body: { emojiId: emoji, replyTo: target },
    });
    expect(react.status).toBe(201);
    expect(react.body).toMatchObject({ fromRole: 'RECEIVER', emojiId: emoji, replyTo: target });
    const sticker = await api.call('POST', `${base}/to-my-santa/messages`, {
      token: receiver.token,
      body: { stickerId: 'thank-you-santa' },
    });
    expect(sticker.status).toBe(201);

    const back = await api.call('GET', `${base}/to-my-receiver/messages`, { token: santa.token });
    expect(back.body.messages.map((m: { fromRole: string }) => m.fromRole)).toEqual([
      'SANTA',
      'SANTA',
      'RECEIVER',
      'RECEIVER',
    ]);
    for (const u of ev.users) {
      expect(back.raw).not.toContain(u.memberId ?? 'x-no-id');
      expect(back.raw).not.toContain(u.nickname!);
      expect(back.raw).not.toContain(u.email);
    }

    // The other person gets one inbox alert (not one per message), with no names in it.
    const alerts = (await api.repo.listNotifications(receiver.memberId!, 50)).filter((n) => n.type === 'CHAT_MESSAGE');
    expect(alerts).toHaveLength(1);
    const santaAlerts = (await api.repo.listNotifications(santa.memberId!, 50)).filter((n) => n.type === 'CHAT_MESSAGE');
    expect(santaAlerts).toHaveLength(1);
    expect(alerts[0]!.text).not.toContain(santa.nickname!);
  });

  it('rejects wrong roles, bad reactions, links in text and unknown ids with INVALID_MESSAGE', async () => {
    const ev = await api.drawnEvent(3);
    const rel = await relations(ev.eventId, ev.users);
    const santa = ev.users[1]!;
    const receiver = rel.receiverOf(santa);
    const base = `/events/${ev.eventId}/threads`;
    const post = (thread: string, user: TestUser, body: unknown) =>
      api.call('POST', `${base}/${thread}/messages`, { token: user.token, body });
    const invalid = async (p: Promise<{ status: number; body: { error: { code: string } } }>) => {
      const res = await p;
      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('INVALID_MESSAGE');
    };

    await invalid(post('to-my-receiver', santa, { emojiId: emoji })); // Santa cannot send emojis
    await invalid(post('to-my-receiver', santa, { stickerId: STICKERS[0]!.id })); // nor stickers
    await invalid(post('to-my-receiver', santa, {}));
    await invalid(post('to-my-receiver', santa, { quickId: 'ask:made-up' }));
    await invalid(post('to-my-receiver', santa, { text: 'mail me a@b.com' }));
    await invalid(post('to-my-receiver', santa, { text: 'x'.repeat(101) }));
    await invalid(post('to-my-receiver', santa, { fromRole: 'RECEIVER', quickId: quick }));
    await invalid(post('to-my-santa', receiver, { quickId: quick })); // receiver cannot send quick chats
    await invalid(post('to-my-santa', receiver, { text: 'hello' })); // nor type
    await invalid(post('to-my-santa', receiver, { stickerId: EVENT_CHEERS[0]!.id })); // cheers are event-only
    await invalid(post('to-my-santa', receiver, { emojiId: 'not-an-emoji' }));
    await invalid(post('to-my-santa', receiver, { emojiId: emoji, replyTo: 'no-such-message' })); // nothing to react to

    const santaMsg = await post('to-my-receiver', santa, { quickId: quick });
    expect(santaMsg.status).toBe(201);
    // The receiver cannot "react" to their own message: replyTo must be a Santa message.
    const mine = await post('to-my-santa', receiver, { emojiId: emoji });
    expect(mine.status).toBe(201);
    await invalid(post('to-my-santa', receiver, { emojiId: emoji, replyTo: mine.body.msgId }));
    expect((await post('to-my-santa', receiver, { emojiId: emoji, replyTo: santaMsg.body.msgId })).status).toBe(201);

    const history = await api.call('GET', `${base}/to-my-receiver/messages`, {
      token: santa.token,
    });
    expect(history.body.messages).toHaveLength(3); // the Santa's quick chat + the receiver's emoji + reaction
  });

  it('the event chat takes stickers and cheers only, shown under nicknames', async () => {
    const ev = await api.drawnEvent(3);
    const u = ev.users[1]!;
    const path = `/events/${ev.eventId}/threads/event/messages`;
    expect(
      (await api.call('POST', path, { token: u.token, body: { stickerId: EVENT_CHEERS[0]!.id } }))
        .status,
    ).toBe(201);
    expect(
      (
        await api.call('POST', path, {
          token: ev.users[2]!.token,
          body: { stickerId: STICKERS[3]!.id },
        })
      ).status,
    ).toBe(201);
    expect(
      (await api.call('POST', path, { token: u.token, body: { quickId: quick } })).body.error
        .code,
    ).toBe('INVALID_MESSAGE');

    const list = await api.call('GET', path, { token: ev.organizer.token });
    expect(list.body.messages.map((m: { fromRole: string }) => m.fromRole)).toEqual([
      u.nickname,
      ev.users[2]!.nickname,
    ]);
    expect(list.raw).not.toContain(u.email);
    expect(list.raw).not.toContain(u.memberId!);
  });

  it('is members-only; private chats open after the draw; unknown threads are 404', async () => {
    const open = await api.createEvent(3);
    const m = open.users[1]!;
    expect(
      (
        await api.call('GET', `/events/${open.eventId}/threads/to-my-receiver/messages`, {
          token: m.token,
        })
      ).body.error.code,
    ).toBe('NOT_DRAWN');
    expect(
      (
        await api.call('POST', `/events/${open.eventId}/threads/event/messages`, {
          token: m.token,
          body: { stickerId: 'heart' },
        })
      ).status,
    ).toBe(201);

    const outsider = await api.login();
    for (const t of ['to-my-receiver', 'to-my-santa', 'event']) {
      expect(
        (
          await api.call('GET', `/events/${open.eventId}/threads/${t}/messages`, {
            token: outsider.token,
          })
        ).status,
      ).toBe(403);
      expect(
        (
          await api.call('POST', `/events/${open.eventId}/threads/${t}/messages`, {
            token: outsider.token,
            body: { stickerId: 'heart' },
          })
        ).status,
      ).toBe(403);
      expect((await api.call('GET', `/events/${open.eventId}/threads/${t}/messages`)).status).toBe(
        401,
      );
    }
    expect(
      (await api.call('GET', `/events/${open.eventId}/threads/secret/messages`, { token: m.token }))
        .status,
    ).toBe(404);
  });

  it('a chat with someone who left is gone', async () => {
    const ev = await api.drawnEvent(5);
    const leaver = ev.users[2]!;
    const rel = await relations(ev.eventId, ev.users);
    const santa = rel.giverTo(leaver);
    await api.call('POST', `/events/${ev.eventId}/threads/to-my-receiver/messages`, {
      token: santa.token,
      body: { stickerId: 'heart' },
    });
    await api.call('POST', `/events/${ev.eventId}/me/leave`, { token: leaver.token });
    // the Santa now has a new receiver and a fresh, empty thread
    const fresh = await api.call('GET', `/events/${ev.eventId}/threads/to-my-receiver/messages`, {
      token: santa.token,
    });
    expect(fresh.body.messages).toEqual([]);
  });
});

describe('notifications: GET /me/notifications and POST /me/notifications/read', () => {
  it('lists my notifications newest first and marks them read; others cannot see them', async () => {
    const ev = await api.drawnEvent(3);
    const me = ev.users[1]!;
    const other = ev.users[2]!;
    api.clock.now = new Date(api.clock.now.getTime() + 60_000);
    await api.call('POST', `/events/${ev.eventId}/me/order`, {
      token: other.token,
      body: { productId: await firstAllowedProduct(ev.eventId, other) },
    });

    const res = await api.call('GET', '/me/notifications', { token: me.token });
    expect(res.status).toBe(200);
    const list = res.body.notifications;
    expect(list.length).toBeGreaterThanOrEqual(1);
    expect(
      list.every((n: { read: boolean; eventId: string }) => !n.read && n.eventId === ev.eventId),
    ).toBe(true);
    const days = list.map((n: { date: string }) => n.date);
    expect(days).toEqual([...days].sort().reverse()); // newest day first
    for (const d of days) expect(d).toMatch(/^\d{4}-\d{2}-\d{2}$/); // a day, never a time
    expect(Object.keys(list[0]).sort()).toEqual([
      'date',
      'eventId',
      'notifId',
      'read',
      'text',
      'type',
    ]);

    expect((await api.call('POST', '/me/notifications/read', { token: me.token })).status).toBe(
      200,
    );
    const after = await api.call('GET', '/me/notifications', { token: me.token });
    expect(after.body.notifications.every((n: { read: boolean }) => n.read)).toBe(true);
    const others = await api.call('GET', '/me/notifications', { token: other.token });
    expect(others.body.notifications.some((n: { read: boolean }) => !n.read)).toBe(true); // untouched
  });

  it('needs a login', async () => {
    expect((await api.call('GET', '/me/notifications')).status).toBe(401);
    expect((await api.call('POST', '/me/notifications/read')).status).toBe(401);
  });
});

describe('logs never contain personal data', () => {
  it('has no names, addresses, emails or phone numbers after all of the above', () => {
    const text = api.logs.join('\n');
    expect(text).not.toMatch(/Person\d/);
    expect(text).not.toContain('Secret Lane');
    expect(text).not.toContain('@');
    expect(text).not.toMatch(/9876543\d{3}/);
  });
});

import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { RepoConflict } from '../src/ports/repository';
import {
  createTestRepo,
  makeEvent,
  makeMember,
  makeNotification,
  makeOrder,
  prefs,
  privateInfo,
  seedEventWithMembers,
} from './helpers';

let ctx: Awaited<ReturnType<typeof createTestRepo>>;
const repo = () => ctx.repo;

beforeAll(async () => {
  ctx = await createTestRepo();
});
afterAll(() => ctx.cleanup());

const conflictOf = async (p: Promise<unknown>) => {
  try {
    await p;
  } catch (e) {
    expect(e).toBeInstanceOf(RepoConflict);
    return (e as RepoConflict).reason;
  }
  throw new Error('expected a RepoConflict');
};

describe('events, invites and members', () => {
  it('creates an event with its invite lookup, organizer and user link', async () => {
    const { event, members } = await seedEventWithMembers(repo(), 1);
    const organizer = members[0]!;
    expect(await repo().getEvent(event.eventId)).toEqual(event);
    expect(await repo().getEventIdByInvite(event.inviteCode)).toBe(event.eventId);
    expect(await repo().getEventIdByInvite('ZZZZZZZZ')).toBeNull();
    expect(await repo().getMember(event.eventId, organizer.memberId)).toEqual(organizer);
    expect(await repo().getMembership(organizer.userId, event.eventId)).toEqual({
      eventId: event.eventId,
      memberId: organizer.memberId,
      role: 'ORGANIZER',
    });
    expect((await repo().listEvents()).map((e) => e.eventId)).toContain(event.eventId);
  });

  it('refuses a duplicate invite code', async () => {
    const { event } = await seedEventWithMembers(repo(), 1);
    const clash = makeEvent({ inviteCode: event.inviteCode });
    const organizer = makeMember(clash.eventId, { role: 'ORGANIZER' });
    expect(await conflictOf(repo().createEvent(clash, organizer))).toBe('INVITE_TAKEN');
    expect(await repo().getEvent(clash.eventId)).toBeNull(); // nothing was written
  });

  it('adds members, lists them, and refuses the same user twice', async () => {
    const { event, members } = await seedEventWithMembers(repo(), 3);
    const listed = await repo().listMembers(event.eventId);
    expect(listed.map((m) => m.memberId).sort()).toEqual(members.map((m) => m.memberId).sort());

    const again = makeMember(event.eventId, { userId: members[1]!.userId });
    expect(await conflictOf(repo().addMember(again))).toBe('ALREADY_MEMBER');
    expect(await repo().getMember(event.eventId, again.memberId)).toBeNull();
  });

  it("lists a user's events", async () => {
    const a = await seedEventWithMembers(repo(), 1);
    const userId = a.members[0]!.userId;
    const second = makeEvent();
    const m2 = makeMember(second.eventId, { userId, role: 'ORGANIZER' });
    await repo().createEvent(second, m2);
    const links = await repo().listUserMemberships(userId);
    expect(links.map((l) => l.eventId).sort()).toEqual([a.event.eventId, second.eventId].sort());
  });

  it('updates a member and the event status', async () => {
    const { event, members } = await seedEventWithMembers(repo(), 2);
    await repo().updateMember(event.eventId, members[1]!.memberId, { status: 'LEFT' });
    expect((await repo().getMember(event.eventId, members[1]!.memberId))!.status).toBe('LEFT');
    await repo().setEventStatus(event.eventId, 'DONE');
    expect((await repo().getEvent(event.eventId))!.status).toBe('DONE');
  });
});

describe('profile, wishlist and rules', () => {
  it('saves the profile and marks it done in one go', async () => {
    const { event, members } = await seedEventWithMembers(repo(), 2);
    const m = members[1]!;
    expect(await repo().getPrivateInfo(m.memberId)).toBeNull();
    await repo().saveProfile(event.eventId, m.memberId, privateInfo(), prefs());
    expect(await repo().getPrivateInfo(m.memberId)).toEqual(privateInfo());
    expect(await repo().getPreferences(m.memberId)).toEqual(prefs());
    expect((await repo().getMember(event.eventId, m.memberId))!.profileDone).toBe(true);
  });

  it('does not write a profile for a member that does not exist', async () => {
    const { event } = await seedEventWithMembers(repo(), 1);
    const ghost = 'ghost-member';
    expect(await conflictOf(repo().saveProfile(event.eventId, ghost, privateInfo(), prefs()))).toBe(
      'NOT_FOUND',
    );
    expect(await repo().getPrivateInfo(ghost)).toBeNull();
  });

  it('replaces the wishlist', async () => {
    const { members } = await seedEventWithMembers(repo(), 1);
    const id = members[0]!.memberId;
    await repo().setWishlist(id, ['books-01', 'music-02', 'games-03'], '2026-12-01T10:00:00.000Z');
    expect((await repo().getWishlist(id)).sort()).toEqual(['books-01', 'games-03', 'music-02']);
    await repo().setWishlist(id, ['music-02', 'plants-01'], '2026-12-02T10:00:00.000Z');
    expect((await repo().getWishlist(id)).sort()).toEqual(['music-02', 'plants-01']);
    await repo().setWishlist(id, [], '2026-12-03T10:00:00.000Z');
    expect(await repo().getWishlist(id)).toEqual([]);
  });

  it('adds, lists and deletes rules', async () => {
    const { event, members } = await seedEventWithMembers(repo(), 3);
    const rule = {
      ruleId: 'r1',
      eventId: event.eventId,
      fromMemberId: members[0]!.memberId,
      toMemberId: members[1]!.memberId,
      twoWay: true,
    };
    await repo().addRule(rule);
    expect(await repo().listRules(event.eventId)).toEqual([rule]);
    expect(await repo().deleteRule(event.eventId, 'r1')).toBe(true);
    expect(await repo().deleteRule(event.eventId, 'r1')).toBe(false);
    expect(await repo().listRules(event.eventId)).toEqual([]);
  });
});

describe('draw and repair writes', () => {
  async function drawnEvent(n = 4) {
    const { event, members } = await seedEventWithMembers(repo(), n);
    const assignments = members.map((m, i) => ({
      giverId: m.memberId,
      receiverId: members[(i + 1) % n]!.memberId,
      threadId: `thread-${i}`,
    }));
    await repo().saveDraw({
      eventId: event.eventId,
      assignments,
      orderBy: '2026-12-18',
      drawDate: '2026-12-10T10:00:00.000Z',
    });
    return { event, members, assignments };
  }

  it('saves the draw, flips the event to DRAWN and stores both directions', async () => {
    const { event, members, assignments } = await drawnEvent();
    const stored = await repo().getEvent(event.eventId);
    expect(stored).toMatchObject({ status: 'DRAWN', orderBy: '2026-12-18' });
    expect(
      (await repo().listAssignments(event.eventId)).sort((a, b) =>
        a.threadId.localeCompare(b.threadId),
      ),
    ).toEqual(assignments);
    expect(await repo().getAssignmentByGiver(event.eventId, members[0]!.memberId)).toEqual(
      assignments[0],
    );
    expect(await repo().getAssignmentByReceiver(event.eventId, members[1]!.memberId)).toEqual(
      assignments[0],
    );
    expect(await repo().getAssignmentByGiver(event.eventId, 'nobody')).toBeNull();
  });

  it('refuses a second draw and leaves the first one untouched', async () => {
    const { event, members, assignments } = await drawnEvent();
    const other = members.map((m, i) => ({
      giverId: m.memberId,
      receiverId: members[(i + 2) % members.length]!.memberId,
      threadId: `other-${i}`,
    }));
    expect(
      await conflictOf(
        repo().saveDraw({
          eventId: event.eventId,
          assignments: other,
          orderBy: 'x',
          drawDate: 'y',
        }),
      ),
    ).toBe('ALREADY_DRAWN');
    expect(await repo().getAssignmentByGiver(event.eventId, members[0]!.memberId)).toEqual(
      assignments[0],
    );
  });

  it('writes a draw of 60 members (more than one transaction)', async () => {
    const { event, members } = await seedEventWithMembers(repo(), 60);
    const assignments = members.map((m, i) => ({
      giverId: m.memberId,
      receiverId: members[(i + 1) % 60]!.memberId,
      threadId: `t${i}`,
    }));
    await repo().saveDraw({ eventId: event.eventId, assignments, orderBy: 'd', drawDate: 'd' });
    expect(await repo().listAssignments(event.eventId)).toHaveLength(60);
  });

  it('applies a repair: leaver out, new pair in, order cancelled, notification stored', async () => {
    const { event, members } = await drawnEvent(5);
    const [m0, m1, m2, m3] = members as [
      (typeof members)[0],
      (typeof members)[0],
      (typeof members)[0],
      (typeof members)[0],
    ];
    // m1 leaves. m0 gave to m1, m1 gave to m2. m0 ordered for m1 (PLACED).
    const order = makeOrder(event.eventId, m0.memberId, m1.memberId);
    await repo().placeOrder(order, []);
    const note = makeNotification(m0.memberId, { type: 'MATCH_CHANGED' });
    await repo().applyRepair({
      eventId: event.eventId,
      leaverId: m1.memberId,
      at: '2026-12-11T10:00:00.000Z',
      putAssignments: [{ giverId: m0.memberId, receiverId: m2.memberId, threadId: 'new-thread' }],
      deleteGiverIds: [m1.memberId],
      deleteReceiverIds: [m1.memberId],
      cancelOrderIds: [order.orderId],
      notifications: [note],
    });
    expect((await repo().getMember(event.eventId, m1.memberId))!.status).toBe('LEFT');
    expect(await repo().getAssignmentByGiver(event.eventId, m1.memberId)).toBeNull();
    expect(await repo().getAssignmentByReceiver(event.eventId, m1.memberId)).toBeNull();
    expect(await repo().getAssignmentByGiver(event.eventId, m0.memberId)).toMatchObject({
      receiverId: m2.memberId,
      threadId: 'new-thread',
    });
    expect(await repo().getAssignmentByReceiver(event.eventId, m2.memberId)).toMatchObject({
      giverId: m0.memberId,
    });
    const cancelled = await repo().getOrder(order.orderId);
    expect(cancelled!.status).toBe('CANCELLED');
    expect(cancelled!.history.at(-1)!.status).toBe('CANCELLED');
    expect(await repo().getOrderByGiver(event.eventId, m0.memberId)).toBeNull(); // lookups freed
    expect((await repo().listNotifications(m0.memberId))[0]).toEqual(note);
    void m3;
  });

  it('refuses a repair that would cancel an order that already shipped, and writes nothing', async () => {
    const { event, members } = await drawnEvent(4);
    const [m0, m1] = members as [(typeof members)[0], (typeof members)[0]];
    const order = makeOrder(event.eventId, m0.memberId, m1.memberId, { status: 'SHIPPED' });
    await repo().placeOrder(order, []);
    expect(
      await conflictOf(
        repo().applyRepair({
          eventId: event.eventId,
          leaverId: m1.memberId,
          at: 'now',
          putAssignments: [],
          deleteGiverIds: [],
          deleteReceiverIds: [],
          cancelOrderIds: [order.orderId],
          notifications: [],
        }),
      ),
    ).toBe('STATUS_CHANGED');
    expect((await repo().getOrder(order.orderId))!.status).toBe('SHIPPED');
    expect((await repo().getMember(event.eventId, m1.memberId))!.status).toBe('ACTIVE'); // rolled back
  });
});

describe('orders', () => {
  it('places an order with both lookups and notifications, and finds it every way', async () => {
    const { event, members } = await seedEventWithMembers(repo(), 3);
    const [giver, receiver] = [members[0]!, members[1]!];
    const order = makeOrder(event.eventId, giver.memberId, receiver.memberId);
    const note = makeNotification(receiver.memberId, { type: 'GIFT_ON_ITS_WAY' });
    await repo().placeOrder(order, [note]);
    expect(await repo().getOrder(order.orderId)).toEqual(order);
    expect(await repo().getOrderByGiver(event.eventId, giver.memberId)).toEqual(order);
    expect(await repo().getOrderByReceiver(event.eventId, receiver.memberId)).toEqual(order);
    expect(await repo().getOrderByGiver(event.eventId, receiver.memberId)).toBeNull();
    expect(await repo().listEventOrders(event.eventId)).toEqual([order]);
    expect((await repo().listAllOrders()).map((o) => o.orderId)).toContain(order.orderId);
    expect(await repo().listNotifications(receiver.memberId)).toEqual([note]);
  });

  it('refuses a second order from the same giver, writing nothing', async () => {
    const { event, members } = await seedEventWithMembers(repo(), 3);
    const first = makeOrder(event.eventId, members[0]!.memberId, members[1]!.memberId);
    await repo().placeOrder(first, []);
    const second = makeOrder(event.eventId, members[0]!.memberId, members[2]!.memberId);
    expect(await conflictOf(repo().placeOrder(second, []))).toBe('ALREADY_ORDERED');
    expect(await repo().getOrder(second.orderId)).toBeNull();
    expect(await repo().listEventOrders(event.eventId)).toHaveLength(1);
  });

  it('moves status forward with history, and notifies', async () => {
    const { event, members } = await seedEventWithMembers(repo(), 3);
    const order = makeOrder(event.eventId, members[0]!.memberId, members[1]!.memberId);
    await repo().placeOrder(order, []);
    const note = makeNotification(members[1]!.memberId, { type: 'ORDER_UPDATE' });
    await repo().updateOrderStatus(order.orderId, 'PLACED', 'PACKED', '2026-12-11T10:00:00.000Z', [
      note,
    ]);
    const after = await repo().getOrder(order.orderId);
    expect(after!.status).toBe('PACKED');
    expect(after!.history.map((h) => h.status)).toEqual(['PLACED', 'PACKED']);
    expect(await repo().listNotifications(members[1]!.memberId)).toEqual([note]);
  });

  it('refuses a stale status change and writes nothing', async () => {
    const { event, members } = await seedEventWithMembers(repo(), 3);
    const order = makeOrder(event.eventId, members[0]!.memberId, members[1]!.memberId);
    await repo().placeOrder(order, []);
    const note = makeNotification(members[1]!.memberId);
    expect(
      await conflictOf(repo().updateOrderStatus(order.orderId, 'PACKED', 'SHIPPED', 'now', [note])),
    ).toBe('STATUS_CHANGED');
    expect((await repo().getOrder(order.orderId))!.status).toBe('PLACED');
    expect(await repo().listNotifications(members[1]!.memberId)).toEqual([]);
    expect(
      await conflictOf(repo().updateOrderStatus('missing', 'PLACED', 'PACKED', 'now', [])),
    ).toBe('NOT_FOUND');
  });

  it('lets the giver order again after a cancellation', async () => {
    const { event, members } = await seedEventWithMembers(repo(), 3);
    const order = makeOrder(event.eventId, members[0]!.memberId, members[1]!.memberId);
    await repo().placeOrder(order, []);
    await repo().updateOrderStatus(order.orderId, 'PLACED', 'CANCELLED', 'now', []);
    const next = makeOrder(event.eventId, members[0]!.memberId, members[2]!.memberId);
    await repo().placeOrder(next, []);
    expect((await repo().getOrderByGiver(event.eventId, members[0]!.memberId))!.orderId).toBe(
      next.orderId,
    );
  });
});

describe('chat and notifications', () => {
  it('stores messages in time order within a thread only', async () => {
    const t = `thread-${Math.random()}`;
    const msg = (msgId: string, at: string, over = {}) => ({
      threadId: t,
      msgId,
      at,
      fromRole: 'SANTA',
      ...over,
    });
    await repo().addMessage(msg('b', '2026-12-02T10:00:00.000Z', { stickerId: 'heart' }));
    await repo().addMessage(msg('a', '2026-12-01T10:00:00.000Z', { questionId: 'q-colour' }));
    await repo().addMessage({ ...msg('c', '2026-12-03T10:00:00.000Z'), threadId: 'other-thread' });
    const list = await repo().listMessages(t);
    expect(list.map((m) => m.msgId)).toEqual(['a', 'b']);
    expect(list[0]).toEqual(msg('a', '2026-12-01T10:00:00.000Z', { questionId: 'q-colour' }));
  });

  it('lists notifications newest first and marks them read', async () => {
    const memberId = `m-${Math.random()}`;
    await repo().addNotification(
      makeNotification(memberId, { notifId: '1', at: '2026-12-01T10:00:00.000Z' }),
    );
    await repo().addNotification(
      makeNotification(memberId, { notifId: '2', at: '2026-12-02T10:00:00.000Z' }),
    );
    await repo().addNotification(makeNotification('someone-else', { notifId: '3' }));
    const list = await repo().listNotifications(memberId);
    expect(list.map((n) => n.notifId)).toEqual(['2', '1']);
    expect(list.every((n) => !n.read)).toBe(true);
    await repo().markNotificationsRead(memberId);
    expect((await repo().listNotifications(memberId)).every((n) => n.read)).toBe(true);
    expect((await repo().listNotifications('someone-else'))[0]!.read).toBe(false);
    await repo().markNotificationsRead(memberId); // nothing left to mark; must not fail
  });
});

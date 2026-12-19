import { QueryCommand } from '@aws-sdk/lib-dynamodb';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createClients } from '../src/repo';
import { createTestRepo, makeOrder, privateInfo, seedEventWithMembers, TEST_DB } from './helpers';

let ctx: Awaited<ReturnType<typeof createTestRepo>>;

beforeAll(async () => {
  ctx = await createTestRepo();
});
afterAll(() => ctx.cleanup());

/** Reads the index directly, the way DynamoDB itself stores it. */
async function rawIndex(partition: string) {
  const { doc } = createClients({ ...TEST_DB, tableName: ctx.tableName });
  const res = await doc.send(
    new QueryCommand({
      TableName: ctx.tableName,
      IndexName: 'GSI1',
      KeyConditionExpression: 'GSI1PK = :pk',
      ExpressionAttributeValues: { ':pk': partition },
    }),
  );
  return res.Items ?? [];
}

describe('GSI1 only carries what the lists need', () => {
  it('never copies the delivery address or history of an order into the index', async () => {
    const { event, members } = await seedEventWithMembers(ctx.repo, 3);
    const order = makeOrder(event.eventId, members[0]!.memberId, members[1]!.memberId, {
      shipTo: privateInfo({ realName: 'Secret Name', address: '99 Hidden Street' }),
    });
    await ctx.repo.placeOrder(order, []);

    const items = await rawIndex('ORDERS');
    expect(items).toHaveLength(1);
    const text = JSON.stringify(items);
    expect(text).not.toContain('Secret Name');
    expect(text).not.toContain('99 Hidden Street');
    expect(items[0]).not.toHaveProperty('shipTo');
    expect(items[0]).not.toHaveProperty('history');
    expect(items[0]).toMatchObject({ orderId: order.orderId, status: 'PLACED' });

    // the full order (with address) is still stored and readable from the table itself
    expect((await ctx.repo.getOrder(order.orderId))!.shipTo.address).toBe('99 Hidden Street');
  });

  it('listAllOrders returns summaries without address or history', async () => {
    const all = await ctx.repo.listAllOrders();
    expect(all.length).toBeGreaterThan(0);
    for (const o of all) {
      expect(Object.keys(o).sort()).toEqual(
        ['createdAt', 'eventId', 'giverId', 'orderId', 'productId', 'receiverId', 'status'].sort(),
      );
    }
  });

  it('event index items hold no member or private data', async () => {
    const { event } = await seedEventWithMembers(ctx.repo, 2);
    const items = await rawIndex('EVENT');
    const mine = items.find((i) => i.eventId === event.eventId)!;
    expect(mine).toBeDefined();
    for (const forbidden of ['realName', 'address', 'phone', 'userId', 'nickname']) {
      expect(mine).not.toHaveProperty(forbidden);
    }
  });
});

describe('cancelled orders', () => {
  it('keep their record for history but disappear from every list', async () => {
    const { event, members } = await seedEventWithMembers(ctx.repo, 3);
    const keep = makeOrder(event.eventId, members[0]!.memberId, members[1]!.memberId);
    const cancel = makeOrder(event.eventId, members[1]!.memberId, members[2]!.memberId);
    await ctx.repo.placeOrder(keep, []);
    await ctx.repo.placeOrder(cancel, []);
    await ctx.repo.updateOrderStatus(cancel.orderId, 'PLACED', 'CANCELLED', 'now', []);

    expect((await ctx.repo.listEventOrders(event.eventId)).map((o) => o.orderId)).toEqual([
      keep.orderId,
    ]);
    const all = (await ctx.repo.listAllOrders()).map((o) => o.orderId);
    expect(all).toContain(keep.orderId);
    expect(all).not.toContain(cancel.orderId);

    // the cancelled order itself is still there, with its history
    const stored = await ctx.repo.getOrder(cancel.orderId);
    expect(stored!.status).toBe('CANCELLED');
    expect(stored!.history.map((h) => h.status)).toEqual(['PLACED', 'CANCELLED']);
  });

  it('getOrders returns full records (with address) for the ids asked', async () => {
    const { event, members } = await seedEventWithMembers(ctx.repo, 2);
    const o = makeOrder(event.eventId, members[0]!.memberId, members[1]!.memberId);
    await ctx.repo.placeOrder(o, []);
    const [found] = await ctx.repo.getOrders([o.orderId, o.orderId, 'missing']);
    expect(found).toEqual(o);
  });
});

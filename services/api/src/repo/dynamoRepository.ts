import {
  BatchGetCommand,
  BatchWriteCommand,
  DeleteCommand,
  GetCommand,
  PutCommand,
  QueryCommand,
  UpdateCommand,
  type DynamoDBDocumentClient,
  type QueryCommandInput,
} from '@aws-sdk/lib-dynamodb';
import type {
  AssignmentRecord,
  EventRecord,
  EventStatus,
  MemberRecord,
  MessageRecord,
  NotificationRecord,
  OrderRecord,
  OrderStatus,
  OrderSummary,
  Preferences,
  PrivateInfo,
  Product,
  RuleRecord,
} from '@sss/shared';
import {
  RepoConflict,
  type RepairWrite,
  type Repository,
  type SaveDrawInput,
  type UserEventLink,
} from '../ports/repository';
import { gsi1, keys, prefix, type Key } from './keys';
import { transact, type TxOp } from './transact';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Item = Record<string, any>;

/** Removes the key and index attributes so only the record's own fields remain. */
function strip<T>(item: Item): T {
  const { PK: _pk, SK: _sk, GSI1PK: _g1, GSI1SK: _g2, ...rest } = item;
  return rest as T;
}

const NOT_EXISTS = 'attribute_not_exists(PK)';
const EXISTS = 'attribute_exists(PK)';

export class DynamoRepository implements Repository {
  constructor(
    private readonly doc: DynamoDBDocumentClient,
    private readonly table: string,
  ) {}

  /* ---------------------------- low-level helpers ---------------------------- */

  private async getItem(key: Key): Promise<Item | null> {
    const res = await this.doc.send(new GetCommand({ TableName: this.table, Key: key }));
    return (res.Item as Item | undefined) ?? null;
  }

  private async queryAll(input: Omit<QueryCommandInput, 'TableName'>): Promise<Item[]> {
    const items: Item[] = [];
    let startKey: Record<string, unknown> | undefined;
    do {
      const res = await this.doc.send(
        new QueryCommand({ TableName: this.table, ...input, ExclusiveStartKey: startKey }),
      );
      items.push(...((res.Items as Item[] | undefined) ?? []));
      startKey = res.LastEvaluatedKey;
    } while (startKey);
    return items;
  }

  private queryPrefix(pk: string, skPrefix: string, extra: Partial<QueryCommandInput> = {}) {
    return this.queryAll({
      KeyConditionExpression: 'PK = :pk AND begins_with(SK, :sk)',
      ExpressionAttributeValues: { ':pk': pk, ':sk': skPrefix },
      ...extra,
    });
  }

  private queryGsi1(pk: string, skPrefix?: string): Promise<Item[]> {
    return this.queryAll({
      IndexName: 'GSI1',
      KeyConditionExpression: skPrefix
        ? 'GSI1PK = :pk AND begins_with(GSI1SK, :sk)'
        : 'GSI1PK = :pk',
      ExpressionAttributeValues: skPrefix ? { ':pk': pk, ':sk': skPrefix } : { ':pk': pk },
    });
  }

  private async batchGet(keyList: Key[]): Promise<Item[]> {
    const out: Item[] = [];
    for (let i = 0; i < keyList.length; i += 100) {
      let pending: Key[] = keyList.slice(i, i + 100);
      while (pending.length > 0) {
        const res = await this.doc.send(
          new BatchGetCommand({ RequestItems: { [this.table]: { Keys: pending } } }),
        );
        out.push(...((res.Responses?.[this.table] as Item[] | undefined) ?? []));
        pending = (res.UnprocessedKeys?.[this.table]?.Keys as Key[] | undefined) ?? [];
      }
    }
    return out;
  }

  private async batchPut(items: Item[]): Promise<void> {
    for (let i = 0; i < items.length; i += 25) {
      let pending = items.slice(i, i + 25).map((Item) => ({ PutRequest: { Item } }));
      while (pending.length > 0) {
        const res = await this.doc.send(
          new BatchWriteCommand({ RequestItems: { [this.table]: pending } }),
        );
        pending = (res.UnprocessedItems?.[this.table] as typeof pending | undefined) ?? [];
      }
    }
  }

  private put(item: Item, condition?: string): TxOp['item'] {
    return {
      Put: {
        TableName: this.table,
        Item: item,
        ...(condition ? { ConditionExpression: condition } : {}),
      },
    };
  }

  private del(key: Key): TxOp['item'] {
    return { Delete: { TableName: this.table, Key: key } };
  }

  /* --------------------------------- events --------------------------------- */

  async createEvent(event: EventRecord, organizer: MemberRecord): Promise<void> {
    await transact(this.doc, [
      {
        item: this.put({ ...keys.invite(event.inviteCode), eventId: event.eventId }, NOT_EXISTS),
        conflict: 'INVITE_TAKEN',
      },
      {
        item: this.put({
          ...keys.event(event.eventId),
          GSI1PK: gsi1.events,
          GSI1SK: `${event.createdAt}#${event.eventId}`,
          ...event,
        }),
      },
      { item: this.put({ ...keys.member(event.eventId, organizer.memberId), ...organizer }) },
      {
        item: this.put({
          ...keys.userEvent(organizer.userId, event.eventId),
          eventId: event.eventId,
          memberId: organizer.memberId,
          role: organizer.role,
        }),
      },
    ]);
  }

  async getEvent(eventId: string): Promise<EventRecord | null> {
    const item = await this.getItem(keys.event(eventId));
    return item ? strip<EventRecord>(item) : null;
  }

  async getEventIdByInvite(inviteCode: string): Promise<string | null> {
    const item = await this.getItem(keys.invite(inviteCode));
    return item ? (item.eventId as string) : null;
  }

  async listEvents(): Promise<EventRecord[]> {
    return (await this.queryGsi1(gsi1.events)).map((i) => strip<EventRecord>(i));
  }

  async setEventStatus(eventId: string, status: EventStatus): Promise<void> {
    await this.doc.send(
      new UpdateCommand({
        TableName: this.table,
        Key: keys.event(eventId),
        UpdateExpression: 'SET #s = :s',
        ConditionExpression: EXISTS,
        ExpressionAttributeNames: { '#s': 'status' },
        ExpressionAttributeValues: { ':s': status },
      }),
    );
  }

  /* --------------------------------- members -------------------------------- */

  async addMember(member: MemberRecord): Promise<void> {
    await transact(this.doc, [
      {
        item: this.put(
          {
            ...keys.userEvent(member.userId, member.eventId),
            eventId: member.eventId,
            memberId: member.memberId,
            role: member.role,
          },
          NOT_EXISTS,
        ),
        conflict: 'ALREADY_MEMBER',
      },
      { item: this.put({ ...keys.member(member.eventId, member.memberId), ...member }) },
    ]);
  }

  async getMember(eventId: string, memberId: string): Promise<MemberRecord | null> {
    const item = await this.getItem(keys.member(eventId, memberId));
    return item ? strip<MemberRecord>(item) : null;
  }

  async listMembers(eventId: string): Promise<MemberRecord[]> {
    const items = await this.queryPrefix(`EVENT#${eventId}`, prefix.member);
    return items.map((i) => strip<MemberRecord>(i));
  }

  async getMembership(userId: string, eventId: string): Promise<UserEventLink | null> {
    const item = await this.getItem(keys.userEvent(userId, eventId));
    return item ? strip<UserEventLink>(item) : null;
  }

  async listUserMemberships(userId: string): Promise<UserEventLink[]> {
    const items = await this.queryPrefix(`USER#${userId}`, prefix.userEvent);
    return items.map((i) => strip<UserEventLink>(i));
  }

  async updateMember(
    eventId: string,
    memberId: string,
    patch: Partial<Pick<MemberRecord, 'status' | 'profileDone'>>,
  ): Promise<void> {
    const names: Record<string, string> = {};
    const values: Record<string, unknown> = {};
    const sets: string[] = [];
    for (const [field, value] of Object.entries(patch)) {
      if (value === undefined) continue;
      names[`#${field}`] = field;
      values[`:${field}`] = value;
      sets.push(`#${field} = :${field}`);
    }
    if (sets.length === 0) return;
    await this.doc.send(
      new UpdateCommand({
        TableName: this.table,
        Key: keys.member(eventId, memberId),
        UpdateExpression: `SET ${sets.join(', ')}`,
        ConditionExpression: EXISTS,
        ExpressionAttributeNames: names,
        ExpressionAttributeValues: values,
      }),
    );
  }

  /* --------------------------- profile and wishlist -------------------------- */

  async saveProfile(
    eventId: string,
    memberId: string,
    info: PrivateInfo,
    prefs: Preferences,
  ): Promise<void> {
    await transact(this.doc, [
      { item: this.put({ ...keys.privateInfo(memberId), ...info }) },
      { item: this.put({ ...keys.prefs(memberId), ...prefs }) },
      {
        item: {
          Update: {
            TableName: this.table,
            Key: keys.member(eventId, memberId),
            UpdateExpression: 'SET profileDone = :t',
            ConditionExpression: EXISTS,
            ExpressionAttributeValues: { ':t': true },
          },
        },
        conflict: 'NOT_FOUND',
      },
    ]);
  }

  async saveDeliveryDetails(
    memberId: string,
    info: PrivateInfo,
    openOrderId: string | null,
  ): Promise<void> {
    const ops: TxOp[] = [{ item: this.put({ ...keys.privateInfo(memberId), ...info }) }];
    if (openOrderId) {
      // The address on an order that has not shipped follows the member's change, in the same
      // transaction. If the order shipped in the meantime, nothing is written at all.
      ops.push({
        item: {
          Update: {
            TableName: this.table,
            Key: keys.order(openOrderId),
            UpdateExpression: 'SET shipTo = :shipTo',
            ConditionExpression: '#s IN (:placed, :packed)',
            ExpressionAttributeNames: { '#s': 'status' },
            ExpressionAttributeValues: {
              ':shipTo': info,
              ':placed': 'PLACED',
              ':packed': 'PACKED',
            },
          },
        },
        conflict: 'STATUS_CHANGED',
      });
    }
    await transact(this.doc, ops);
  }

  async getPrivateInfo(memberId: string): Promise<PrivateInfo | null> {
    const item = await this.getItem(keys.privateInfo(memberId));
    return item ? strip<PrivateInfo>(item) : null;
  }

  async getPreferences(memberId: string): Promise<Preferences | null> {
    const item = await this.getItem(keys.prefs(memberId));
    return item ? strip<Preferences>(item) : null;
  }

  async getWishlist(memberId: string): Promise<string[]> {
    const items = await this.queryPrefix(`MEMBER#${memberId}`, prefix.wish);
    return items
      .sort((a, b) => String(a.addedAt).localeCompare(String(b.addedAt)))
      .map((i) => i.productId as string);
  }

  async setWishlist(memberId: string, productIds: string[], at: string): Promise<void> {
    const wanted = new Set(productIds);
    const existing = new Set(await this.getWishlist(memberId));
    const ops: TxOp[] = [];
    for (const id of existing)
      if (!wanted.has(id)) ops.push({ item: this.del(keys.wish(memberId, id)) });
    for (const id of wanted) {
      if (!existing.has(id)) {
        ops.push({ item: this.put({ ...keys.wish(memberId, id), productId: id, addedAt: at }) });
      }
    }
    await transact(this.doc, ops);
  }

  /* ---------------------------------- rules --------------------------------- */

  async listRules(eventId: string): Promise<RuleRecord[]> {
    const items = await this.queryPrefix(`EVENT#${eventId}`, prefix.rule);
    return items.map((i) => strip<RuleRecord>(i));
  }

  async addRule(rule: RuleRecord): Promise<void> {
    await this.doc.send(
      new PutCommand({
        TableName: this.table,
        Item: { ...keys.rule(rule.eventId, rule.ruleId), ...rule },
      }),
    );
  }

  async deleteRule(eventId: string, ruleId: string): Promise<boolean> {
    const res = await this.doc.send(
      new DeleteCommand({
        TableName: this.table,
        Key: keys.rule(eventId, ruleId),
        ReturnValues: 'ALL_OLD',
      }),
    );
    return res.Attributes !== undefined;
  }

  /* ---------------------------------- draw ---------------------------------- */

  async saveDraw(input: SaveDrawInput): Promise<void> {
    const { eventId } = input;
    // The status flip goes first: with chunking, only the first chunk carries the condition, so
    // two organizers pressing Draw at once cannot both write assignments.
    const ops: TxOp[] = [
      {
        item: {
          Update: {
            TableName: this.table,
            Key: keys.event(eventId),
            UpdateExpression: 'SET #s = :drawn, orderBy = :orderBy, drawDate = :drawDate',
            ConditionExpression: '#s = :open',
            ExpressionAttributeNames: { '#s': 'status' },
            ExpressionAttributeValues: {
              ':drawn': 'DRAWN',
              ':open': 'OPEN',
              ':orderBy': input.orderBy,
              ':drawDate': input.drawDate,
            },
          },
        },
        conflict: 'ALREADY_DRAWN',
      },
    ];
    for (const a of input.assignments) ops.push(...this.assignmentOps(eventId, a));
    await transact(this.doc, ops);
  }

  private assignmentOps(eventId: string, a: AssignmentRecord): TxOp[] {
    const row = { giverId: a.giverId, receiverId: a.receiverId, threadId: a.threadId };
    return [
      { item: this.put({ ...keys.gives(eventId, a.giverId), ...row }) },
      { item: this.put({ ...keys.gets(eventId, a.receiverId), ...row }) },
    ];
  }

  async listAssignments(eventId: string): Promise<AssignmentRecord[]> {
    const items = await this.queryPrefix(`EVENT#${eventId}`, prefix.gives);
    return items.map((i) => strip<AssignmentRecord>(i));
  }

  async getAssignmentByGiver(eventId: string, giverId: string): Promise<AssignmentRecord | null> {
    const item = await this.getItem(keys.gives(eventId, giverId));
    return item ? strip<AssignmentRecord>(item) : null;
  }

  async getAssignmentByReceiver(
    eventId: string,
    receiverId: string,
  ): Promise<AssignmentRecord | null> {
    const item = await this.getItem(keys.gets(eventId, receiverId));
    return item ? strip<AssignmentRecord>(item) : null;
  }

  async applyRepair(input: RepairWrite): Promise<void> {
    const { eventId } = input;
    const ops: TxOp[] = [
      {
        item: {
          Update: {
            TableName: this.table,
            Key: keys.member(eventId, input.leaverId),
            UpdateExpression: 'SET #s = :left',
            ConditionExpression: EXISTS,
            ExpressionAttributeNames: { '#s': 'status' },
            ExpressionAttributeValues: { ':left': 'LEFT' },
          },
        },
        conflict: 'NOT_FOUND',
      },
    ];
    for (const g of input.deleteGiverIds) ops.push({ item: this.del(keys.gives(eventId, g)) });
    for (const r of input.deleteReceiverIds) ops.push({ item: this.del(keys.gets(eventId, r)) });
    for (const a of input.putAssignments) ops.push(...this.assignmentOps(eventId, a));

    for (const orderId of input.cancelOrderIds) {
      const order = await this.getOrder(orderId);
      if (!order || order.status === 'CANCELLED') continue;
      ops.push(...this.statusOps(order, ['PLACED', 'PACKED'], 'CANCELLED', input.at));
    }
    for (const n of input.notifications) ops.push(this.notificationOp(n));
    await transact(this.doc, ops);
  }

  async resetDraw(eventId: string): Promise<void> {
    // Assignments are removed first and the event is flipped back last, so if this fails halfway
    // the event is still DRAWN and the reset can simply be run again.
    const assignments = await this.listAssignments(eventId);
    const ops: TxOp[] = [];
    for (const a of assignments) {
      ops.push({ item: this.del(keys.gives(eventId, a.giverId)) });
      ops.push({ item: this.del(keys.gets(eventId, a.receiverId)) });
    }
    ops.push({
      item: {
        Update: {
          TableName: this.table,
          Key: keys.event(eventId),
          UpdateExpression: 'SET #s = :open, orderBy = :none REMOVE drawDate',
          ConditionExpression: EXISTS,
          ExpressionAttributeNames: { '#s': 'status' },
          ExpressionAttributeValues: { ':open': 'OPEN', ':none': null },
        },
      },
      conflict: 'NOT_FOUND',
    });
    await transact(this.doc, ops);
  }

  /* --------------------------------- catalog -------------------------------- */

  async putProducts(products: Product[]): Promise<void> {
    await this.batchPut(
      products.map((p) => ({
        ...keys.product(p.productId),
        GSI1PK: gsi1.catalog,
        GSI1SK: `${p.category}#${p.productId}`,
        ...p,
      })),
    );
  }

  async getProduct(productId: string): Promise<Product | null> {
    const item = await this.getItem(keys.product(productId));
    return item ? strip<Product>(item) : null;
  }

  async getProducts(productIds: string[]): Promise<Product[]> {
    const unique = [...new Set(productIds)];
    const items = await this.batchGet(unique.map((id) => keys.product(id)));
    const byId = new Map(items.map((i) => [i.productId as string, strip<Product>(i)]));
    return unique.flatMap((id) => (byId.has(id) ? [byId.get(id)!] : []));
  }

  async listProducts(): Promise<Product[]> {
    return (await this.queryGsi1(gsi1.catalog)).map((i) => strip<Product>(i));
  }

  async listProductsByCategory(category: string): Promise<Product[]> {
    return (await this.queryGsi1(gsi1.catalog, `${category}#`)).map((i) => strip<Product>(i));
  }

  /* --------------------------------- orders --------------------------------- */

  async placeOrder(order: OrderRecord, notifications: NotificationRecord[]): Promise<void> {
    const { eventId, orderId } = order;
    await transact(this.doc, [
      {
        item: this.put({
          ...keys.order(orderId),
          GSI1PK: gsi1.orders,
          GSI1SK: `${order.createdAt}#${orderId}`,
          ...order,
        }),
      },
      {
        item: this.put({ ...keys.orderFrom(eventId, order.giverId), orderId }, NOT_EXISTS),
        conflict: 'ALREADY_ORDERED',
      },
      {
        item: this.put({ ...keys.orderTo(eventId, order.receiverId), orderId }, NOT_EXISTS),
        conflict: 'ALREADY_ORDERED',
      },
      ...notifications.map((n) => this.notificationOp(n)),
    ]);
  }

  async getOrder(orderId: string): Promise<OrderRecord | null> {
    const item = await this.getItem(keys.order(orderId));
    return item ? strip<OrderRecord>(item) : null;
  }

  private async orderViaLookup(lookup: Key): Promise<OrderRecord | null> {
    const ref = await this.getItem(lookup);
    return ref ? this.getOrder(ref.orderId as string) : null;
  }

  getOrderByGiver(eventId: string, giverId: string): Promise<OrderRecord | null> {
    return this.orderViaLookup(keys.orderFrom(eventId, giverId));
  }

  getOrderByReceiver(eventId: string, receiverId: string): Promise<OrderRecord | null> {
    return this.orderViaLookup(keys.orderTo(eventId, receiverId));
  }

  async getOrders(orderIds: string[]): Promise<OrderRecord[]> {
    const items = await this.batchGet([...new Set(orderIds)].map((id) => keys.order(id)));
    return items.map((i) => strip<OrderRecord>(i));
  }

  /** Active orders of one event. CANCELLED orders stay stored for history but are not listed. */
  async listEventOrders(eventId: string): Promise<OrderRecord[]> {
    const refs = await this.queryPrefix(`EVENT#${eventId}`, prefix.orderFrom);
    const orders = await this.getOrders(refs.map((r) => r.orderId as string));
    return orders.filter((o) => o.status !== 'CANCELLED');
  }

  /** Every active order (no address, no history). CANCELLED orders are not listed. */
  async listAllOrders(): Promise<OrderSummary[]> {
    const items = await this.queryGsi1(gsi1.orders);
    return items.map((i) => strip<OrderSummary>(i)).filter((o) => o.status !== 'CANCELLED');
  }

  async updateOrderStatus(
    orderId: string,
    from: OrderStatus,
    to: OrderStatus,
    at: string,
    notifications: NotificationRecord[],
  ): Promise<void> {
    const order = await this.getOrder(orderId);
    if (!order) throw new RepoConflict('NOT_FOUND');
    await transact(this.doc, [
      ...this.statusOps(order, [from], to, at),
      ...notifications.map((n) => this.notificationOp(n)),
    ]);
  }

  async setOrderReaction(
    orderId: string,
    reaction: { reactionId: string; at: string },
    notifications: NotificationRecord[],
  ): Promise<void> {
    const order = await this.getOrder(orderId);
    if (!order) throw new RepoConflict('NOT_FOUND');
    if (order.status !== 'DELIVERED') throw new RepoConflict('STATUS_CHANGED');
    await transact(this.doc, [
      {
        item: {
          Update: {
            TableName: this.table,
            Key: keys.order(orderId),
            UpdateExpression: 'SET reaction = :r',
            // Once only, and only on a delivered gift (checked again here against races).
            ConditionExpression: '#s = :delivered AND attribute_not_exists(reaction)',
            ExpressionAttributeNames: { '#s': 'status' },
            ExpressionAttributeValues: { ':r': reaction, ':delivered': 'DELIVERED' },
          },
        },
        conflict: 'ALREADY_REACTED',
      },
      ...notifications.map((n) => this.notificationOp(n)),
    ]);
  }

  async setOrderReview(
    orderId: string,
    review: { rating: number; text?: string; at: string },
    notifications: NotificationRecord[],
  ): Promise<void> {
    const order = await this.getOrder(orderId);
    if (!order) throw new RepoConflict('NOT_FOUND');
    if (order.status !== 'DELIVERED') throw new RepoConflict('STATUS_CHANGED');
    await transact(this.doc, [
      {
        item: {
          Update: {
            TableName: this.table,
            Key: keys.order(orderId),
            UpdateExpression: 'SET review = :r',
            ConditionExpression: '#s = :delivered AND attribute_not_exists(review)',
            ExpressionAttributeNames: { '#s': 'status' },
            ExpressionAttributeValues: { ':r': review, ':delivered': 'DELIVERED' },
          },
        },
        conflict: 'ALREADY_REVIEWED',
      },
      ...notifications.map((n) => this.notificationOp(n)),
    ]);
  }

  async putCustomProduct(product: Product): Promise<void> {
    // No GSI1 keys: it must not show up in anybody's catalogue.
    await this.doc.send(new PutCommand({ TableName: this.table, Item: { ...keys.product(product.productId), ...product } }));
  }

  async setOrderTease(orderId: string, nextTeaseAt: string, sentOne: boolean): Promise<void> {
    await this.doc.send(
      new UpdateCommand({
        TableName: this.table,
        Key: keys.order(orderId),
        UpdateExpression: 'SET nextTeaseAt = :t, teaseCount = if_not_exists(teaseCount, :zero) + :inc',
        ExpressionAttributeValues: { ':t': nextTeaseAt, ':zero': 0, ':inc': sentOne ? 1 : 0 },
      }),
    );
  }

  async setUserEmail(userId: string, email: string): Promise<void> {
    await this.doc.send(new PutCommand({ TableName: this.table, Item: { ...keys.userEmail(userId), email } }));
  }

  async getUserEmail(userId: string): Promise<string | null> {
    const item = await this.getItem(keys.userEmail(userId));
    return typeof item?.email === 'string' ? item.email : null;
  }

  async setOrderLink(orderId: string, amazonUrl: string | null): Promise<void> {
    try {
      await this.doc.send(
        new UpdateCommand({
          TableName: this.table,
          Key: keys.order(orderId),
          UpdateExpression: amazonUrl === null ? 'REMOVE amazonUrl' : 'SET amazonUrl = :u',
          ConditionExpression: 'attribute_exists(PK) AND #s <> :cancelled',
          ExpressionAttributeNames: { '#s': 'status' },
          ExpressionAttributeValues: {
            ...(amazonUrl === null ? {} : { ':u': amazonUrl }),
            ':cancelled': 'CANCELLED',
          },
        }),
      );
    } catch (err) {
      if (err instanceof Error && err.name === 'ConditionalCheckFailedException') {
        throw new RepoConflict('STATUS_CHANGED');
      }
      throw err;
    }
  }

  /**
   * Moves an order to a new status (and appends to its history) only if it is currently in one of
   * `allowedFrom`. A cancelled order also frees its giver and receiver lookups so a new order
   * can be placed later.
   */
  private statusOps(
    order: OrderRecord,
    allowedFrom: OrderStatus[],
    to: OrderStatus,
    at: string,
  ): TxOp[] {
    const values: Record<string, unknown> = {
      ':to': to,
      ':entry': [{ status: to, at }],
    };
    allowedFrom.forEach((s, i) => (values[`:from${i}`] = s));
    const ops: TxOp[] = [
      {
        item: {
          Update: {
            TableName: this.table,
            Key: keys.order(order.orderId),
            UpdateExpression:
              'SET #s = :to, history = list_append(if_not_exists(history, :empty), :entry)',
            ConditionExpression: `#s IN (${allowedFrom.map((_, i) => `:from${i}`).join(', ')})`,
            ExpressionAttributeNames: { '#s': 'status' },
            ExpressionAttributeValues: { ...values, ':empty': [] },
          },
        },
        conflict: 'STATUS_CHANGED',
      },
    ];
    if (to === 'CANCELLED') {
      ops.push({ item: this.del(keys.orderFrom(order.eventId, order.giverId)) });
      ops.push({ item: this.del(keys.orderTo(order.eventId, order.receiverId)) });
    }
    return ops;
  }

  /* ---------------------------------- chat ---------------------------------- */

  async addMessage(message: MessageRecord): Promise<void> {
    await this.doc.send(
      new PutCommand({
        TableName: this.table,
        Item: { ...keys.message(message.threadId, message.at, message.msgId), ...message },
      }),
    );
  }

  async listMessages(threadId: string, limit = 200): Promise<MessageRecord[]> {
    const res = await this.doc.send(
      new QueryCommand({
        TableName: this.table,
        KeyConditionExpression: 'PK = :pk AND begins_with(SK, :sk)',
        ExpressionAttributeValues: { ':pk': `THREAD#${threadId}`, ':sk': prefix.message },
        Limit: limit,
      }),
    );
    return ((res.Items as Item[] | undefined) ?? []).map((i) => strip<MessageRecord>(i));
  }

  /* ------------------------------ notifications ----------------------------- */

  private notificationOp(n: NotificationRecord): TxOp {
    return {
      item: this.put({ ...keys.notification(n.memberId, n.at, n.notifId), ...n }),
    };
  }

  async addNotification(notification: NotificationRecord): Promise<void> {
    await this.doc.send(
      new PutCommand({
        TableName: this.table,
        Item: {
          ...keys.notification(notification.memberId, notification.at, notification.notifId),
          ...notification,
        },
      }),
    );
  }

  async listNotifications(memberId: string, limit = 100): Promise<NotificationRecord[]> {
    const res = await this.doc.send(
      new QueryCommand({
        TableName: this.table,
        KeyConditionExpression: 'PK = :pk AND begins_with(SK, :sk)',
        ExpressionAttributeValues: { ':pk': `MEMBER#${memberId}`, ':sk': prefix.notification },
        ScanIndexForward: false, // newest first
        Limit: limit,
      }),
    );
    return ((res.Items as Item[] | undefined) ?? []).map((i) => strip<NotificationRecord>(i));
  }

  async markNotificationsRead(memberId: string): Promise<void> {
    const unread = await this.queryPrefix(`MEMBER#${memberId}`, prefix.notification, {
      FilterExpression: '#r = :false',
      ExpressionAttributeNames: { '#r': 'read' },
      ExpressionAttributeValues: {
        ':pk': `MEMBER#${memberId}`,
        ':sk': prefix.notification,
        ':false': false,
      },
    });
    await Promise.all(
      unread.map((item) =>
        this.doc.send(
          new UpdateCommand({
            TableName: this.table,
            Key: { PK: item.PK, SK: item.SK },
            UpdateExpression: 'SET #r = :true',
            ExpressionAttributeNames: { '#r': 'read' },
            ExpressionAttributeValues: { ':true': true },
          }),
        ),
      ),
    );
  }
}

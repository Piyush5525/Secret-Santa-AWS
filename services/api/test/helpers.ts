import { randomUUID } from 'node:crypto';
import type {
  EventRecord,
  MemberRecord,
  NotificationRecord,
  OrderRecord,
  PrivateInfo,
  Preferences,
} from '@sss/shared';
import type { DbConfig } from '../src/config';
import { createClients, deleteTable, DynamoRepository, ensureTable } from '../src/repo';

export const TEST_DB: Omit<DbConfig, 'tableName'> = {
  region: 'ap-south-1',
  dynamoEndpoint: process.env.DYNAMO_ENDPOINT ?? 'http://localhost:8000',
  accessKeyId: 'local',
  secretAccessKey: 'local',
};

/** A fresh, empty table just for one test file, so tests never touch the dev data. */
export async function createTestRepo() {
  const tableName = `SSS_TEST_${randomUUID().slice(0, 8)}`;
  const { raw, doc } = createClients({ ...TEST_DB, tableName });
  await ensureTable(raw, tableName);
  return {
    repo: new DynamoRepository(doc, tableName),
    tableName,
    cleanup: () => deleteTable(raw, tableName),
  };
}

const id = () => randomUUID();
const now = () => new Date().toISOString();

export function makeEvent(over: Partial<EventRecord> = {}): EventRecord {
  const eventId = id();
  return {
    eventId,
    name: 'Office Santa',
    budgetInr: 1000,
    giftDay: '2026-12-25',
    orderBy: null,
    status: 'OPEN',
    inviteCode: randomUUID().replace(/-/g, '').slice(0, 8).toUpperCase(),
    organizerMemberId: id(),
    createdAt: now(),
    ...over,
  };
}

export function makeMember(eventId: string, over: Partial<MemberRecord> = {}): MemberRecord {
  return {
    eventId,
    memberId: id(),
    userId: id(),
    nickname: 'Snowy Reindeer',
    status: 'ACTIVE',
    profileDone: false,
    role: 'MEMBER',
    ...over,
  };
}

export const privateInfo = (over: Partial<PrivateInfo> = {}): PrivateInfo => ({
  realName: 'Test Person',
  city: 'Pune',
  state: 'Maharashtra',
  address: '12 Test Lane',
  pincode: '411001',
  phone: '9876543210',
  ...over,
});

export const prefs = (): Preferences => ({
  likes: ['Books', 'Games', 'Music'],
  dislikes: ['Fashion', 'Plants', 'Handmade'],
  interestTags: ['reading', 'coffee'],
});

export function makeOrder(
  eventId: string,
  giverId: string,
  receiverId: string,
  over: Partial<OrderRecord> = {},
): OrderRecord {
  const at = now();
  return {
    orderId: id(),
    eventId,
    giverId,
    receiverId,
    productId: 'books-01',
    status: 'PLACED',
    shipTo: privateInfo(),
    history: [{ status: 'PLACED', at }],
    createdAt: at,
    ...over,
  };
}

export function makeNotification(
  memberId: string,
  over: Partial<NotificationRecord> = {},
): NotificationRecord {
  return {
    memberId,
    notifId: id(),
    at: now(),
    type: 'MATCH_READY',
    text: 'Your match is ready!',
    read: false,
    ...over,
  };
}

/** Creates an event with an organizer and `n - 1` more members. Returns them all (organizer first). */
export async function seedEventWithMembers(
  repo: DynamoRepository,
  n: number,
  eventOver: Partial<EventRecord> = {},
) {
  const organizer = makeMember('', { role: 'ORGANIZER', nickname: 'Jolly Elf' });
  const event = makeEvent({ organizerMemberId: organizer.memberId, ...eventOver });
  organizer.eventId = event.eventId;
  await repo.createEvent(event, organizer);
  const members = [organizer];
  for (let i = 1; i < n; i++) {
    const m = makeMember(event.eventId, { nickname: `Member ${i}` });
    await repo.addMember(m);
    members.push(m);
  }
  return { event, members };
}

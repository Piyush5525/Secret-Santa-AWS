/** Partition and sort keys for every item type (Section 5). Nothing else builds keys. */
export interface Key {
  PK: string;
  SK: string;
}

export const keys = {
  event: (eventId: string): Key => ({ PK: `EVENT#${eventId}`, SK: 'META' }),
  invite: (code: string): Key => ({ PK: `INVITE#${code}`, SK: 'META' }),
  member: (eventId: string, memberId: string): Key => ({
    PK: `EVENT#${eventId}`,
    SK: `MEMBER#${memberId}`,
  }),
  userEvent: (userId: string, eventId: string): Key => ({
    PK: `USER#${userId}`,
    SK: `EVENT#${eventId}`,
  }),
  privateInfo: (memberId: string): Key => ({ PK: `MEMBER#${memberId}`, SK: 'PRIVATE' }),
  prefs: (memberId: string): Key => ({ PK: `MEMBER#${memberId}`, SK: 'PREFS' }),
  wish: (memberId: string, productId: string): Key => ({
    PK: `MEMBER#${memberId}`,
    SK: `WISH#${productId}`,
  }),
  rule: (eventId: string, ruleId: string): Key => ({
    PK: `EVENT#${eventId}`,
    SK: `RULE#${ruleId}`,
  }),
  gives: (eventId: string, giverId: string): Key => ({
    PK: `EVENT#${eventId}`,
    SK: `GIVES#${giverId}`,
  }),
  gets: (eventId: string, receiverId: string): Key => ({
    PK: `EVENT#${eventId}`,
    SK: `GETS#${receiverId}`,
  }),
  userEmail: (userId: string): Key => ({ PK: `USEREMAIL#${userId}`, SK: 'META' }),
  product: (productId: string): Key => ({ PK: `PRODUCT#${productId}`, SK: 'META' }),
  order: (orderId: string): Key => ({ PK: `ORDER#${orderId}`, SK: 'META' }),
  orderFrom: (eventId: string, giverId: string): Key => ({
    PK: `EVENT#${eventId}`,
    SK: `ORDERFROM#${giverId}`,
  }),
  orderTo: (eventId: string, receiverId: string): Key => ({
    PK: `EVENT#${eventId}`,
    SK: `ORDERTO#${receiverId}`,
  }),
  message: (threadId: string, at: string, msgId: string): Key => ({
    PK: `THREAD#${threadId}`,
    SK: `MSG#${at}#${msgId}`,
  }),
  notification: (memberId: string, at: string, notifId: string): Key => ({
    PK: `MEMBER#${memberId}`,
    SK: `NOTIF#${at}#${notifId}`,
  }),
};

/** Sort-key prefixes for queries. */
export const prefix = {
  member: 'MEMBER#',
  userEvent: 'EVENT#',
  wish: 'WISH#',
  rule: 'RULE#',
  gives: 'GIVES#',
  orderFrom: 'ORDERFROM#',
  message: 'MSG#',
  notification: 'NOTIF#',
};

/** GSI1 partitions. The catalog is the spec's use; events and orders reuse it as sparse lists. */
export const gsi1 = {
  catalog: 'CATALOG',
  events: 'EVENT',
  orders: 'ORDERS',
};

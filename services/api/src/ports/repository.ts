import type {
  AssignmentRecord,
  EventRecord,
  EventStatus,
  MemberRecord,
  MemberRole,
  MessageRecord,
  NotificationRecord,
  OrderRecord,
  OrderStatus,
  OrderSummary,
  PrivateInfo,
  Preferences,
  Product,
  RuleRecord,
} from '@sss/shared';

/**
 * Thrown when a write lost a race or broke a uniqueness rule. Handlers translate it into the
 * right API error (for example ALREADY_DRAWN or ALREADY_ORDERED).
 */
export type ConflictReason =
  | 'INVITE_TAKEN'
  | 'ALREADY_MEMBER'
  | 'ALREADY_DRAWN'
  | 'ALREADY_ORDERED'
  | 'STATUS_CHANGED'
  | 'ALREADY_REACTED'
  | 'ALREADY_REVIEWED'
  | 'NOT_FOUND';

export class RepoConflict extends Error {
  readonly reason: ConflictReason;
  constructor(reason: ConflictReason) {
    super(reason);
    this.name = 'RepoConflict';
    this.reason = reason;
  }
}

export interface UserEventLink {
  eventId: string;
  memberId: string;
  role: MemberRole;
}

export interface SaveDrawInput {
  eventId: string;
  assignments: AssignmentRecord[];
  orderBy: string;
  drawDate: string;
}

/** Everything one dropout repair writes, applied together. */
export interface RepairWrite {
  eventId: string;
  leaverId: string;
  at: string;
  /** New or changed pairs; each gets a GIVES# and a GETS# row. */
  putAssignments: AssignmentRecord[];
  /** Givers whose GIVES# row goes away (the leaver, and a freed giver). */
  deleteGiverIds: string[];
  /** Receivers whose GETS# row goes away (the leaver). */
  deleteReceiverIds: string[];
  /** Orders to cancel. Only PLACED or PACKED orders can be cancelled; shipped ones are refused. */
  cancelOrderIds: string[];
  notifications: NotificationRecord[];
}

/**
 * Every read and write the app needs (Section 5). Handlers only ever see this interface;
 * the DynamoDB code lives in `repo/` and a future adapter can replace it.
 */
export interface Repository {
  /* Events */
  /** Creates the event, its invite lookup, the organizer member and their user link. */
  createEvent(event: EventRecord, organizer: MemberRecord): Promise<void>; // INVITE_TAKEN
  getEvent(eventId: string): Promise<EventRecord | null>;
  getEventIdByInvite(inviteCode: string): Promise<string | null>;
  listEvents(): Promise<EventRecord[]>;
  setEventStatus(eventId: string, status: EventStatus): Promise<void>;

  /* Members */
  addMember(member: MemberRecord): Promise<void>; // ALREADY_MEMBER
  getMember(eventId: string, memberId: string): Promise<MemberRecord | null>;
  listMembers(eventId: string): Promise<MemberRecord[]>;
  getMembership(userId: string, eventId: string): Promise<UserEventLink | null>;
  listUserMemberships(userId: string): Promise<UserEventLink[]>;
  updateMember(
    eventId: string,
    memberId: string,
    patch: Partial<Pick<MemberRecord, 'status' | 'profileDone'>>,
  ): Promise<void>;

  /* Profile (private info, tastes, wishlist) */
  /** Saves private info and tastes and marks the member's profile as done, in one transaction. */
  saveProfile(
    eventId: string,
    memberId: string,
    info: PrivateInfo,
    prefs: Preferences,
  ): Promise<void>;
  /**
   * After the draw: saves changed delivery details. If `openOrderId` is given, that order's
   * shipTo snapshot is updated in the same transaction, and only while it is PLACED or PACKED
   * (STATUS_CHANGED otherwise, with nothing written).
   */
  saveDeliveryDetails(
    memberId: string,
    info: PrivateInfo,
    openOrderId: string | null,
  ): Promise<void>;
  getPrivateInfo(memberId: string): Promise<PrivateInfo | null>;
  getPreferences(memberId: string): Promise<Preferences | null>;
  getWishlist(memberId: string): Promise<string[]>;
  setWishlist(memberId: string, productIds: string[], at: string): Promise<void>;

  /* Rules */
  listRules(eventId: string): Promise<RuleRecord[]>;
  addRule(rule: RuleRecord): Promise<void>;
  deleteRule(eventId: string, ruleId: string): Promise<boolean>;

  /* Draw */
  /** Writes every pair and flips the event OPEN -> DRAWN, once. */
  saveDraw(input: SaveDrawInput): Promise<void>; // ALREADY_DRAWN
  listAssignments(eventId: string): Promise<AssignmentRecord[]>;
  getAssignmentByGiver(eventId: string, giverId: string): Promise<AssignmentRecord | null>;
  getAssignmentByReceiver(eventId: string, receiverId: string): Promise<AssignmentRecord | null>;
  applyRepair(input: RepairWrite): Promise<void>; // STATUS_CHANGED if an order already shipped
  /** Dev safety net: removes every assignment and sets the event back to OPEN. */
  resetDraw(eventId: string): Promise<void>;

  /* Catalog */
  putProducts(products: Product[]): Promise<void>;
  getProduct(productId: string): Promise<Product | null>;
  getProducts(productIds: string[]): Promise<Product[]>;
  listProducts(): Promise<Product[]>;
  listProductsByCategory(category: string): Promise<Product[]>;

  /* Orders */
  /** Writes the order and its two lookups, plus notifications, once per giver. */
  placeOrder(order: OrderRecord, notifications: NotificationRecord[]): Promise<void>; // ALREADY_ORDERED
  getOrder(orderId: string): Promise<OrderRecord | null>;
  getOrderByGiver(eventId: string, giverId: string): Promise<OrderRecord | null>;
  getOrderByReceiver(eventId: string, receiverId: string): Promise<OrderRecord | null>;
  getOrders(orderIds: string[]): Promise<OrderRecord[]>;
  /** Active orders of one event (CANCELLED ones are kept for history but not listed). */
  listEventOrders(eventId: string): Promise<OrderRecord[]>;
  /** Every active order as a summary: no address, no history. Use getOrders for the full record. */
  listAllOrders(): Promise<OrderSummary[]>;
  /** Moves an order from one status to the next; STATUS_CHANGED if it is no longer in `from`. */
  updateOrderStatus(
    orderId: string,
    from: OrderStatus,
    to: OrderStatus,
    at: string,
    notifications: NotificationRecord[],
  ): Promise<void>;
  /**
   * Saves the receiver's unboxing reaction on a DELIVERED order, once only, plus notifications.
   * STATUS_CHANGED if the order is not DELIVERED; ALREADY_REACTED if a reaction is already set.
   */
  setOrderReaction(
    orderId: string,
    reaction: { reactionId: string; at: string },
    notifications: NotificationRecord[],
  ): Promise<void>;

  /**
   * Saves the receiver's review on a DELIVERED order, once only, plus notifications.
   * STATUS_CHANGED if the order is not DELIVERED; ALREADY_REVIEWED if a review is already set.
   */
  setOrderReview(
    orderId: string,
    review: { rating: number; text?: string; at: string },
    notifications: NotificationRecord[],
  ): Promise<void>;
  /** A gift typed in by a Santa (not in the catalogue): stored so lookups work, never listed. */
  putCustomProduct(product: Product): Promise<void>;
  /** Schedules the next playful teaser mail for an order and counts the one just sent. */
  setOrderTease(orderId: string, nextTeaseAt: string, sentOne: boolean): Promise<void>;
  /** The login email of a user, kept server-side only so teaser mails can be sent. */
  setUserEmail(userId: string, email: string): Promise<void>;
  getUserEmail(userId: string): Promise<string | null>;
  /** Sets (or, with null, removes) the Santa's Amazon link on an order that is not cancelled. */
  setOrderLink(orderId: string, amazonUrl: string | null): Promise<void>;

  /* Chat */
  addMessage(message: MessageRecord): Promise<void>;
  listMessages(threadId: string, limit?: number): Promise<MessageRecord[]>;

  /* Notifications */
  addNotification(notification: NotificationRecord): Promise<void>;
  listNotifications(memberId: string, limit?: number): Promise<NotificationRecord[]>;
  markNotificationsRead(memberId: string): Promise<void>;
}

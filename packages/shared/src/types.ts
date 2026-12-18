import type { Category } from './constants/categories';
import type { InterestTag } from './constants/interestTags';

/* ------------------------------------------------------------------ */
/* Stored entities (Section 5). Only backend code ever sees these.     */
/* API responses use the DTO types further below.                      */
/* ------------------------------------------------------------------ */

export type EventStatus = 'OPEN' | 'DRAWN' | 'DONE';
export type MemberStatus = 'ACTIVE' | 'LEFT';
export type MemberRole = 'ORGANIZER' | 'MEMBER';
export type OrderStatus = 'PLACED' | 'PACKED' | 'SHIPPED' | 'DELIVERED' | 'CANCELLED';
export type ThreadKind = 'to-my-receiver' | 'to-my-santa' | 'event';
export type MessageRole = 'SANTA' | 'RECEIVER';

export interface EventRecord {
  eventId: string;
  name: string;
  budgetInr: number;
  giftDay: string; // YYYY-MM-DD
  drawDate?: string; // ISO time of the draw
  orderBy: string | null; // YYYY-MM-DD, set at draw time
  status: EventStatus;
  inviteCode: string;
  organizerMemberId: string;
  createdAt: string;
  /** Set once, when the organizer runs the "Guess your Santa" reveal. */
  revealedAt?: string;
}

export interface MemberRecord {
  eventId: string;
  memberId: string;
  userId: string;
  nickname: string;
  status: MemberStatus;
  profileDone: boolean;
  role: MemberRole;
}

export interface PrivateInfo {
  realName: string;
  city: string;
  state: string;
  address: string;
  pincode: string;
  phone: string;
}

export interface Preferences {
  likes: Category[]; // exactly 3
  dislikes: Category[]; // exactly 3
  interestTags: InterestTag[];
}

export interface RuleRecord {
  ruleId: string;
  eventId: string;
  fromMemberId: string;
  toMemberId: string;
  twoWay: boolean;
}

export interface AssignmentRecord {
  giverId: string;
  receiverId: string;
  threadId: string;
}

export interface Product {
  productId: string;
  title: string;
  category: Category;
  priceInr: number;
  imagePath: string;
  tags: InterestTag[];
}

export interface OrderHistoryEntry {
  status: OrderStatus;
  at: string; // ISO time
}

export interface OrderRecord {
  orderId: string;
  eventId: string;
  giverId: string;
  receiverId: string;
  productId: string;
  status: OrderStatus;
  shipTo: PrivateInfo; // snapshot copy taken at order time
  history: OrderHistoryEntry[];
  createdAt: string;
  /** The receiver's unboxing reaction (a REACTIONS id), set once after DELIVERED. */
  reaction?: { reactionId: string; at: string };
  /**
   * The receiver's "Guess your Santa" guess, set once after DELIVERED. Only whether it was right
   * is kept, never the typed name. It stays hidden from everyone until the organizer reveals.
   */
  guess?: { correct: boolean; at: string };
}

/**
 * What GSI1 holds for an order: ids, product and status only. No address, no history.
 * Lists that need the delivery address fetch the full order separately.
 */
export type OrderSummary = Pick<
  OrderRecord,
  'orderId' | 'eventId' | 'giverId' | 'receiverId' | 'productId' | 'status' | 'createdAt'
>;

export interface MessageRecord {
  threadId: string;
  msgId: string;
  at: string; // ISO time
  fromRole: MessageRole | string; // SANTA / RECEIVER, or a nickname in the event thread
  questionId?: string;
  answerId?: string;
  stickerId?: string;
}

export type NotificationType =
  | 'PROFILE_REMINDER'
  | 'MATCH_READY'
  | 'ORDER_REMINDER'
  | 'GIFT_ON_ITS_WAY'
  | 'GIFT_ARRIVED'
  | 'COUNTDOWN'
  | 'MATCH_CHANGED'
  | 'ORDER_UPDATE'
  | 'GIFT_REACTION'
  | 'SANTA_REVEALED';

export interface NotificationRecord {
  memberId: string;
  notifId: string;
  at: string;
  type: NotificationType;
  text: string;
  read: boolean;
}

/* ------------------------------------------------------------------ */
/* Pure-logic types shared by core and the API                         */
/* ------------------------------------------------------------------ */

/** Random source in [0, 1). Injectable so tests are deterministic. */
export type Random = () => number;

export interface RuleLike {
  fromMemberId: string;
  toMemberId: string;
  twoWay: boolean;
}

/* ------------------------------------------------------------------ */
/* Response DTOs. Each is produced by a whitelist mapper in the API.   */
/* ------------------------------------------------------------------ */

export interface ProductDto {
  productId: string;
  title: string;
  category: Category;
  priceInr: number;
  imageUrl: string;
  tags: InterestTag[];
}

export interface EventDto {
  eventId: string;
  name: string;
  budgetInr: number;
  giftDay: string;
  orderBy: string | null;
  status: EventStatus;
  memberCount: number;
}

export interface MyEventDto {
  eventId: string;
  name: string;
  role: MemberRole;
  nickname: string;
  status: EventStatus;
}

/**
 * What the organizer sees for each member: real name and profile status. No nickname.
 * `memberId` is an opaque id the organizer needs to write rules; it is never linked to a nickname.
 * `realName` is null until the member has filled in their profile.
 */
export interface OrganizerMemberDto {
  memberId: string;
  realName: string | null;
  profileDone: boolean;
  status: MemberStatus;
}

export interface RuleDto {
  ruleId: string;
  fromMemberId: string;
  toMemberId: string;
  /** Real names, shown to the organizer only. */
  fromName: string;
  toName: string;
  twoWay: boolean;
}

/** A member's own profile (only ever returned to that member). */
export interface ProfileDto {
  profileDone: boolean;
  realName?: string;
  city?: string;
  state?: string;
  address?: string;
  pincode?: string;
  phone?: string;
  likes?: Category[];
  dislikes?: Category[];
  interestTags?: InterestTag[];
  wishlist: string[]; // product ids
}

/** What the fulfilment (ops) team sees: where to ship and what, never who is giving. */
export interface OpsOrderDto {
  orderId: string;
  status: OrderStatus;
  createdAt: string;
  parcelLabel: string;
  shipTo: PrivateInfo;
  product: ProductDto;
}

export interface OrganizerStatsDto {
  joined: number;
  profilesDone: number;
  notOrdered: number;
  placed: number;
  shipped: number;
  delivered: number;
}

export interface MatchDto {
  receiver: {
    nickname: string;
    likes: Category[];
    dislikes: Category[];
    interestTags: InterestTag[];
    wishlist: ProductDto[];
  };
  budgetInr: number;
  orderBy: string | null;
  myOrder?: {
    orderId: string;
    status: OrderStatus;
    product: ProductDto;
    /** How the receiver reacted after unboxing, once they have. No date, nothing else. */
    reaction?: ReactionDto;
  };
}

/** An unboxing reaction as shown to the Santa (or back to the receiver who sent it). */
export interface ReactionDto {
  id: string;
  label: string;
  emoji: string;
}

/**
 * What a receiver sees about their gift. Nothing here has a time of day: only `date` (India time,
 * rounded to the day), so the receiver cannot match it to anything their Santa did at a moment.
 * A gift is "NONE" until it has been packed (the Santa's own click is never visible).
 */
export interface IncomingDto {
  status: 'NONE' | 'ON_ITS_WAY' | 'DELIVERED';
  /** YYYY-MM-DD (India time) of the latest step. Absent when status is NONE. */
  date?: string;
  product?: ProductDto; // only when DELIVERED
  /** The reaction this receiver sent, if any (only possible once DELIVERED). */
  myReaction?: ReactionDto;
}

/**
 * "Guess your Santa". Before the reveal a member only learns whether they may still guess and
 * whether they already have: never whether a guess was right. Real names never appear here;
 * after the reveal the Santa is shown by event nickname, and the leaderboard lists nicknames.
 */
export type RevealDto =
  | {
      revealed: false;
      /** True when my gift is DELIVERED and I have not guessed yet. */
      canGuess: boolean;
      guessed: boolean;
    }
  | {
      revealed: true;
      guessed: boolean;
      /** Whether my guess was right; null if I did not guess. */
      guessedRight: boolean | null;
      /** Who gave me my gift, by nickname; null if I had no Santa at the end. */
      mySecretSanta: { nickname: string } | null;
      /** Whether the person I gifted guessed me; null if they did not guess (or I had no one). */
      myReceiverGuessedMe: boolean | null;
      leaderboard: LeaderboardDto;
    };

export interface LeaderboardDto {
  /** How many people guessed, and how many of them were right. */
  guesses: number;
  correct: number;
  /** The members who guessed right, first to crack it first. Nicknames only, no dates. */
  detectives: Array<{ rank: number; nickname: string }>;
}

/** Chat messages carry the day they were sent, never the time (see NotificationDto). */
export interface MessageDto {
  msgId: string;
  /** YYYY-MM-DD, India time. */
  date: string;
  fromRole: string;
  questionId?: string;
  answerId?: string;
  stickerId?: string;
}

export interface NotificationDto {
  notifId: string;
  /** The user's own event the notification belongs to. */
  eventId: string;
  /**
   * YYYY-MM-DD, India time. Never a time of day: a receiver must not be able to match when a
   * gift notice arrived to when someone did something. The list is newest first.
   */
  date: string;
  type: NotificationType;
  text: string;
  read: boolean;
}

export interface GiftIdeaDto {
  product: ProductDto;
  why: string;
}

export interface BlockingGroupDto {
  /** Real names; only ever returned to the organizer. */
  stuckMembers: string[];
  canOnlyGiveTo: string[];
}

export interface DrawFixDto {
  ruleId: string;
  description: string;
  /** How many stuck members would gain a new possible receiver. */
  touches: number;
  /** True if removing just this rule makes the draw possible. */
  makesFeasible: boolean;
}

export type DrawCheckDto =
  | { ok: true }
  | { ok: false; blockingGroup: BlockingGroupDto; message: string; fixes: DrawFixDto[] };

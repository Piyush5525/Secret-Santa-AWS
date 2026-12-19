import { findReaction } from '@sss/shared';
import type {
  EventRecord,
  IncomingDto,
  MatchDto,
  MemberRecord,
  OrderRecord,
  Preferences,
  PrivateInfo,
  ProfileDto,
  Product,
  ReactionDto,
  ReviewDto,
  TrackerStepDto,
} from '@sss/shared';
import { dayOf } from './chat';
import { toProductDto } from './product';

/** A member's own profile. Only ever returned to that member. */
export function toProfileDto(
  info: PrivateInfo | null,
  prefs: Preferences | null,
  wishlist: string[],
): ProfileDto {
  if (!info || !prefs) return { profileDone: false, wishlist: [...wishlist] };
  return {
    profileDone: true,
    realName: info.realName,
    city: info.city,
    state: info.state,
    address: info.address,
    pincode: info.pincode,
    phone: info.phone,
    likes: [...prefs.likes],
    dislikes: [...prefs.dislikes],
    interestTags: [...prefs.interestTags],
    wishlist: [...wishlist],
  };
}

/**
 * What a Santa sees about the person they gift: nickname and tastes only.
 * Deliberately takes the receiver's MemberRecord and copies just the nickname, so no id, name,
 * city or address can slip through.
 */
export function toMatchDto(input: {
  event: EventRecord;
  receiver: MemberRecord;
  prefs: Preferences;
  wishlist: Product[];
  myOrder?: { order: OrderRecord; product: Product };
}): MatchDto {
  const dto: MatchDto = {
    receiver: {
      nickname: input.receiver.nickname,
      likes: [...input.prefs.likes],
      dislikes: [...input.prefs.dislikes],
      interestTags: [...input.prefs.interestTags],
      wishlist: input.wishlist.map(toProductDto),
    },
    budgetInr: input.event.budgetInr,
    orderBy: input.event.orderBy ?? null,
  };
  if (input.myOrder) {
    dto.myOrder = {
      orderId: input.myOrder.order.orderId,
      status: input.myOrder.order.status,
      product: toProductDto(input.myOrder.product),
      tracker: toTracker(input.myOrder.order),
    };
    if (input.myOrder.order.amazonUrl) dto.myOrder.amazonUrl = input.myOrder.order.amazonUrl;
    const review = toReviewDto(input.myOrder.order);
    if (review) dto.myOrder.review = review;
    const reaction = toReactionDto(input.myOrder.order);
    if (reaction) dto.myOrder.reaction = reaction;
  }
  return dto;
}

/**
 * What a receiver sees about their gift. It is built from the status, the day of the latest step
 * and the product alone, so nothing here can point to the giver:
 *  - a PLACED order is still "NONE": the moment the Santa clicks "order" must not be visible;
 *    the receiver first hears about it when the gift is packed (by ops or the simulator);
 *  - the only time shown is a date (India time), never a time of day;
 *  - the product appears only once it is DELIVERED.
 */
export function toIncomingDto(order: OrderRecord | null, product: Product | null): IncomingDto {
  if (!order || order.status === 'CANCELLED' || order.status === 'PLACED')
    return { status: 'NONE' };
  const date = dayOf(order.history.at(-1)?.at ?? order.createdAt);
  if (order.status === 'DELIVERED') {
    const dto: IncomingDto = { status: 'DELIVERED', date };
    if (product) dto.product = toProductDto(product);
    const reaction = toReactionDto(order);
    if (reaction) dto.myReaction = reaction;
    const review = toReviewDto(order);
    if (review) dto.myReview = review;
    return dto;
  }
  return { status: 'ON_ITS_WAY', date };
}

/**
 * The unboxing reaction on an order, as id + label + emoji. Deliberately no date: the Santa only
 * learns *how* the gift landed, and the receiver only ever sees their own reaction.
 */
export function toReactionDto(order: OrderRecord): ReactionDto | undefined {
  const r = order.reaction ? findReaction(order.reaction.reactionId) : undefined;
  return r ? { id: r.id, label: r.label, emoji: r.emoji } : undefined;
}

/** Every status the order has reached, with the day (India time). The Santa and organizer see this. */
export function toTracker(order: OrderRecord): TrackerStepDto[] {
  return order.history.map((h) => ({ status: h.status, date: dayOf(h.at) }));
}

/** Stars and words only, no date and no name. */
export function toReviewDto(order: OrderRecord): ReviewDto | undefined {
  if (!order.review) return undefined;
  const dto: ReviewDto = { rating: order.review.rating };
  if (order.review.text) dto.text = order.review.text;
  return dto;
}

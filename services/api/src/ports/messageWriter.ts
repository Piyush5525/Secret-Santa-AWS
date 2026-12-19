export type MessageKind =
  | 'PROFILE_REMINDER'
  | 'MATCH_READY'
  | 'ORDER_REMINDER'
  | 'GIFT_ON_ITS_WAY'
  | 'GIFT_ARRIVED'
  | 'COUNTDOWN'
  | 'MATCH_CHANGED'
  // Fixed-wording notices used by the repair and fulfilment steps:
  | 'GIVER_FREED'
  | 'GIFT_RESENT'
  | 'ORDER_PACKED'
  | 'ORDER_SHIPPED'
  | 'ORDER_DELIVERED'
  | 'GIFT_SHIPPED'
  // Sent to a Santa when their receiver reacts to the unboxed gift:
  | 'GIFT_REACTION'
  // Sent to a Santa when their receiver reviews the gift:
  | 'GIFT_REVIEW'
  // Sent when the other person in your private chat sends something:
  | 'CHAT_FROM_SANTA'
  | 'CHAT_FROM_RECEIVER';

export interface MessageContext {
  /** Days until gift day, for COUNTDOWN. */
  daysLeft?: number;
}

/**
 * Writes the short, fun text of a notification (at most 25 words). It never receives names,
 * cities or products, so it cannot leak them. The local adapter uses templates; an Amazon
 * Bedrock adapter can replace it later.
 */
export interface MessageWriter {
  write(kind: MessageKind, context?: MessageContext): Promise<string>;
}

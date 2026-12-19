import type { Product } from '@sss/shared';

/** What the advisor knows about the receiver: tastes only, never who they are. */
export interface ReceiverTastes {
  likes: readonly string[];
  dislikes: readonly string[];
  interestTags: readonly string[];
  wishlistIds: readonly string[];
}

export interface GiftAdviceInput {
  /** The full catalog. The advisor must only suggest allowed products (liked, not disliked, in budget). */
  catalog: readonly Product[];
  receiver: ReceiverTastes;
  budgetInr: number;
  /** At most this many ideas (default 5). */
  limit?: number;
}

export interface GiftIdea {
  product: Product;
  /** One friendly sentence, e.g. "Matches their love of coffee and fits your budget." */
  why: string;
}

/**
 * Suggests gifts. The local adapter is our own scorer; an Amazon Bedrock adapter can replace it
 * later, with the local one kept as a fallback.
 */
export interface GiftAdvisor {
  suggest(input: GiftAdviceInput): Promise<GiftIdea[]>;
}

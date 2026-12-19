import { suggestGifts } from '@sss/core';
import type { Category } from '@sss/shared';
import type { GiftAdviceInput, GiftAdvisor, GiftIdea } from '../../ports/giftAdvisor';

/** Our own rule-based advisor: the scorer from Section 7.7 over the allowed products. */
export class LocalGiftAdvisor implements GiftAdvisor {
  async suggest(input: GiftAdviceInput): Promise<GiftIdea[]> {
    const ideas = suggestGifts(
      input.catalog,
      {
        likes: input.receiver.likes as readonly Category[],
        dislikes: input.receiver.dislikes as readonly Category[],
        interestTags: input.receiver.interestTags,
        wishlistIds: input.receiver.wishlistIds,
      },
      input.budgetInr,
      input.limit ?? 5,
    );
    // suggestGifts already filters; this is a second lock so a disliked or over-budget product
    // can never come out of this adapter even if the filter were changed by mistake.
    return ideas
      .filter(
        ({ product }) =>
          !input.receiver.dislikes.includes(product.category) &&
          product.priceInr <= input.budgetInr,
      )
      .map(({ product, why }) => ({ product, why }));
  }
}

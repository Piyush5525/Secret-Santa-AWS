import type { Category, Product } from '@sss/shared';

/** What the scorer and the catalog filter need to know about a receiver. */
export interface ReceiverProfile {
  likes: readonly Category[];
  dislikes: readonly Category[];
  interestTags: readonly string[];
  wishlistIds: readonly string[];
}

export interface GiftIdea {
  product: Product;
  score: number;
  why: string;
}

const matchingTags = (p: Product, r: ReceiverProfile): string[] =>
  p.tags.filter((t) => r.interestTags.includes(t));

/**
 * 7.7 score = 5 if on the wishlist + 3 if the category is liked
 *           + 1 per matching interest tag + (1 - |price - 0.8 * budget| / budget)
 */
export function scoreProduct(p: Product, r: ReceiverProfile, budgetInr: number): number {
  let score = 0;
  if (r.wishlistIds.includes(p.productId)) score += 5;
  if (r.likes.includes(p.category)) score += 3;
  score += matchingTags(p, r).length;
  score += 1 - Math.abs(p.priceInr - 0.8 * budgetInr) / budgetInr;
  return score;
}

/** One friendly sentence. Never mentions names or cities. */
export function buildReason(p: Product, r: ReceiverProfile, budgetInr: number): string {
  const tags = matchingTags(p, r);
  const budget = `your ₹${budgetInr} budget`;
  if (r.wishlistIds.includes(p.productId)) return `It is on their wishlist and fits ${budget}.`;
  if (tags.length > 0) return `Matches their love of ${tags[0]} and fits ${budget}.`;
  if (r.likes.includes(p.category)) {
    return `A great pick from ${p.category}, one of their favourite categories, within ${budget}.`;
  }
  return `A thoughtful pick that fits ${budget}.`;
}

export function toIdea(p: Product, r: ReceiverProfile, budgetInr: number): GiftIdea {
  return { product: p, score: scoreProduct(p, r, budgetInr), why: buildReason(p, r, budgetInr) };
}

/** Highest score first; ties broken by productId so results are stable. */
export function rankProducts(
  products: readonly Product[],
  r: ReceiverProfile,
  budgetInr: number,
): GiftIdea[] {
  return products
    .map((p) => toIdea(p, r, budgetInr))
    .sort((a, b) => b.score - a.score || a.product.productId.localeCompare(b.product.productId));
}

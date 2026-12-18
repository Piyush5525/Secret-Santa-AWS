import type { Product } from '@sss/shared';
import { rankProducts, type GiftIdea, type ReceiverProfile } from './giftScore';

/** 7.6: a gift should cost at least 40% of the budget... */
export const MIN_PRICE_FRACTION = 0.4;
/** ...unless fewer than this many products pass, then only the 40% floor is dropped. */
export const MIN_RESULTS_BEFORE_RELAX = 5;

const baseAllowed = (p: Product, r: ReceiverProfile, budgetInr: number): boolean =>
  r.likes.includes(p.category) && !r.dislikes.includes(p.category) && p.priceInr <= budgetInr;

/**
 * 7.6 Allowed products for a receiver, best first (scored by 7.7).
 * Rules: category in likes, category not in dislikes, price <= budget, price >= 40% of budget.
 * Safety net: if fewer than 5 products pass, drop ONLY the 40% floor.
 * The budget maximum and disliked categories are never relaxed.
 */
export function filterCatalogRanked(
  products: readonly Product[],
  r: ReceiverProfile,
  budgetInr: number,
): GiftIdea[] {
  const eligible = products.filter((p) => baseAllowed(p, r, budgetInr));
  const floor = MIN_PRICE_FRACTION * budgetInr;
  const strict = eligible.filter((p) => p.priceInr >= floor);
  const chosen = strict.length >= MIN_RESULTS_BEFORE_RELAX ? strict : eligible;
  return rankProducts(chosen, r, budgetInr);
}

export function filterCatalog(
  products: readonly Product[],
  r: ReceiverProfile,
  budgetInr: number,
): Product[] {
  return filterCatalogRanked(products, r, budgetInr).map((i) => i.product);
}

export type ProductCheck = 'OK' | 'PRODUCT_NOT_ALLOWED' | 'OVER_BUDGET';

/** What `placeOrder` uses. Disliked or unliked category first, then budget, then the filter. */
export function checkProductAllowed(
  productId: string,
  catalog: readonly Product[],
  r: ReceiverProfile,
  budgetInr: number,
): ProductCheck {
  const product = catalog.find((p) => p.productId === productId);
  if (!product) return 'PRODUCT_NOT_ALLOWED';
  if (r.dislikes.includes(product.category) || !r.likes.includes(product.category)) {
    return 'PRODUCT_NOT_ALLOWED';
  }
  if (product.priceInr > budgetInr) return 'OVER_BUDGET';
  const allowed = filterCatalog(catalog, r, budgetInr);
  return allowed.some((p) => p.productId === productId) ? 'OK' : 'PRODUCT_NOT_ALLOWED';
}

/** Top ideas for the Santa (3 to 5 are shown), each with a "why" sentence. */
export function suggestGifts(
  catalog: readonly Product[],
  r: ReceiverProfile,
  budgetInr: number,
  limit = 5,
): GiftIdea[] {
  return filterCatalogRanked(catalog, r, budgetInr).slice(0, limit);
}

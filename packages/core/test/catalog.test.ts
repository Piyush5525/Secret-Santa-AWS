import { describe, expect, it } from 'vitest';
import { CATEGORIES, INTEREST_TAGS, type Category, type Product } from '@sss/shared';
import {
  buildReason,
  checkProductAllowed,
  filterCatalog,
  mulberry32,
  scoreProduct,
  shuffle,
  suggestGifts,
  type ReceiverProfile,
} from '../src';

const PRICES = [199, 399, 699, 999, 1499];

/** 12 categories x 5 price points = 60 products, like the seed. */
const catalog: Product[] = CATEGORIES.flatMap((category, ci) =>
  PRICES.map((priceInr, pi) => ({
    productId: `p-${ci}-${pi}`,
    title: `${category} ${priceInr}`,
    category,
    priceInr,
    imagePath: `/images/p-${ci}-${pi}.svg`,
    tags: [INTEREST_TAGS[(ci * 5 + pi) % INTEREST_TAGS.length]!],
  })),
);

const profile = (over: Partial<ReceiverProfile> = {}): ReceiverProfile => ({
  likes: ['Books', 'Games', 'Music'],
  dislikes: ['Fashion', 'Plants', 'Handmade'],
  interestTags: [],
  wishlistIds: [],
  ...over,
});

describe('7.6 catalog filter', () => {
  it('returns only liked, not disliked, in-budget products at or above 40% of the budget', () => {
    const budget = 1000;
    const result = filterCatalog(catalog, profile(), budget);
    expect(result.length).toBeGreaterThan(0);
    for (const p of result) {
      expect(['Books', 'Games', 'Music']).toContain(p.category);
      expect(p.priceInr).toBeLessThanOrEqual(budget);
      expect(p.priceInr).toBeGreaterThanOrEqual(400); // 40% of 1000
    }
    // 3 categories x prices 699 and 999 = 6 products pass, so the floor is kept
    expect(result).toHaveLength(6);
  });

  it('safety net: with fewer than 5 results it drops only the 40% floor', () => {
    const r = profile({ likes: ['Books', 'Fitness', 'Stationery'], dislikes: [] });
    // budget 500: floor 200. In-budget: 199, 399 per category. Only 399 passes the floor = 3 products (< 5).
    const result = filterCatalog(catalog, r, 500);
    expect(result).toHaveLength(6); // floor dropped, so 199 and 399 for all three categories
    expect(result.some((p) => p.priceInr < 200)).toBe(true);
    expect(result.every((p) => p.priceInr <= 500)).toBe(true);
  });

  it('never relaxes the budget maximum or disliked categories, for any profile or budget', () => {
    const rng = mulberry32(2026);
    for (let i = 0; i < 300; i++) {
      const picks = shuffle(CATEGORIES, rng) as Category[];
      const likes = picks.slice(0, 3);
      const dislikes = picks.slice(3, 6);
      const budget = [150, 300, 500, 800, 1000, 1500, 2500][Math.floor(rng() * 7)]!;
      const result = filterCatalog(catalog, profile({ likes, dislikes }), budget);
      for (const p of result) {
        expect(dislikes).not.toContain(p.category);
        expect(likes).toContain(p.category);
        expect(p.priceInr).toBeLessThanOrEqual(budget);
      }
    }
  });

  it('returns nothing when the budget is below every price', () => {
    expect(filterCatalog(catalog, profile(), 100)).toEqual([]);
  });
});

describe('checkProductAllowed (used by placeOrder)', () => {
  const find = (category: string, price: number) =>
    catalog.find((p) => p.category === category && p.priceInr === price)!.productId;

  it('accepts an allowed product', () => {
    expect(checkProductAllowed(find('Books', 699), catalog, profile(), 1000)).toBe('OK');
  });

  it('rejects unknown ids, disliked and not-liked categories', () => {
    expect(checkProductAllowed('nope', catalog, profile(), 1000)).toBe('PRODUCT_NOT_ALLOWED');
    expect(checkProductAllowed(find('Fashion', 699), catalog, profile(), 1000)).toBe(
      'PRODUCT_NOT_ALLOWED',
    );
    expect(checkProductAllowed(find('Fitness', 699), catalog, profile(), 1000)).toBe(
      'PRODUCT_NOT_ALLOWED',
    );
  });

  it('rejects over-budget products with OVER_BUDGET', () => {
    expect(checkProductAllowed(find('Books', 1499), catalog, profile(), 1000)).toBe('OVER_BUDGET');
  });

  it('rejects below-floor products when enough others pass', () => {
    expect(checkProductAllowed(find('Books', 199), catalog, profile(), 1000)).toBe(
      'PRODUCT_NOT_ALLOWED',
    );
  });

  it('allows below-floor products when the safety net applies', () => {
    const r = profile({ likes: ['Books', 'Fitness', 'Stationery'], dislikes: [] });
    expect(checkProductAllowed(find('Books', 199), catalog, r, 500)).toBe('OK');
  });
});

describe('7.7 gift scorer', () => {
  const book = catalog.find((p) => p.category === 'Books' && p.priceInr === 999)!;

  it('adds 5 for wishlist, 3 for liked category, 1 per matching tag, and a price-fit bonus', () => {
    const base = scoreProduct(book, profile(), 1000);
    expect(base).toBeCloseTo(3 + (1 - Math.abs(999 - 800) / 1000), 5);
    const wish = scoreProduct(book, profile({ wishlistIds: [book.productId] }), 1000);
    expect(wish - base).toBeCloseTo(5, 5);
    const tagged = scoreProduct(book, profile({ interestTags: [...book.tags] }), 1000);
    expect(tagged - base).toBeCloseTo(book.tags.length, 5);
  });

  it('prefers a price close to 80% of the budget', () => {
    const near = catalog.find((p) => p.category === 'Books' && p.priceInr === 699)!;
    const far = catalog.find((p) => p.category === 'Books' && p.priceInr === 199)!;
    expect(scoreProduct(near, profile(), 1000)).toBeGreaterThan(scoreProduct(far, profile(), 1000));
  });

  it('suggestGifts returns at most 5 allowed ideas, wishlist first, each with a why', () => {
    const wish = catalog.find((p) => p.category === 'Music' && p.priceInr === 699)!;
    const ideas = suggestGifts(catalog, profile({ wishlistIds: [wish.productId] }), 1000);
    expect(ideas.length).toBeGreaterThanOrEqual(3);
    expect(ideas.length).toBeLessThanOrEqual(5);
    expect(ideas[0]!.product.productId).toBe(wish.productId);
    for (const idea of ideas) {
      expect(idea.why.length).toBeGreaterThan(10);
      expect(profile().dislikes).not.toContain(idea.product.category);
      expect(idea.product.priceInr).toBeLessThanOrEqual(1000);
    }
    expect(suggestGifts(catalog, profile(), 1000, 2)).toHaveLength(2);
  });

  it('writes a reason for each situation, mentioning the budget', () => {
    const tag = book.tags[0]!;
    expect(buildReason(book, profile({ wishlistIds: [book.productId] }), 1000)).toContain(
      'wishlist',
    );
    expect(buildReason(book, profile({ interestTags: [tag] }), 1000)).toBe(
      `Matches their love of ${tag} and fits your ₹1000 budget.`,
    );
    expect(buildReason(book, profile(), 1000)).toContain('favourite categories');
    expect(buildReason(book, profile({ likes: [] }), 1000)).toContain('₹1000');
  });
});

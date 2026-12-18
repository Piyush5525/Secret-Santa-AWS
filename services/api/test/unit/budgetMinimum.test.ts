import { describe, expect, it } from 'vitest';
import { BUDGET_MIN_INR, CATEGORIES, type Category } from '@sss/shared';
import { filterCatalog, suggestGifts } from '@sss/core';
import { LocalGiftAdvisor } from '../../src/adapters/local/localGiftAdvisor';
import { loadProducts } from '../../../../seed/catalog';

const catalog = loadProducts();

/** Every way to like 3 of the 12 categories (220), each with 3 different categories disliked. */
function allLikeCombos(): Array<{ likes: Category[]; dislikes: Category[] }> {
  const out: Array<{ likes: Category[]; dislikes: Category[] }> = [];
  for (let a = 0; a < 12; a++) {
    for (let b = a + 1; b < 12; b++) {
      for (let c = b + 1; c < 12; c++) {
        const likes = [CATEGORIES[a]!, CATEGORIES[b]!, CATEGORIES[c]!];
        const dislikes = CATEGORIES.filter((x) => !likes.includes(x)).slice(0, 3);
        out.push({ likes, dislikes });
      }
    }
  }
  return out;
}

const profile = (likes: Category[], dislikes: Category[]) => ({
  likes,
  dislikes,
  interestTags: [],
  wishlistIds: [],
});

/** Budgets from the minimum up: awkward boundaries first, then a sweep. */
const BUDGETS = [
  BUDGET_MIN_INR,
  301,
  348,
  349,
  399,
  400,
  448,
  449,
  450,
  498,
  499,
  500,
  648,
  649,
  650,
  898,
  899,
  900,
  999,
  1000,
  1498,
  1499,
  1500,
  10_000,
  ...Array.from({ length: 18 }, (_, i) => 300 + i * 74),
];

describe('the minimum budget guarantees enough gifts', () => {
  it('the minimum budget is 300', () => {
    expect(BUDGET_MIN_INR).toBe(300);
  });

  it('every category has a product at 199 or 249, so 3 liked categories always give 3 gifts', () => {
    for (const category of CATEGORIES) {
      const cheapest = Math.min(
        ...catalog.filter((p) => p.category === category).map((p) => p.priceInr),
      );
      expect(cheapest, category).toBeLessThanOrEqual(249);
    }
  });

  it('any 3 liked categories give at least 3 catalog items and 3 suggestions, at every budget from 300', async () => {
    const advisor = new LocalGiftAdvisor();
    const combos = allLikeCombos();
    expect(combos).toHaveLength(220);

    for (const { likes, dislikes } of combos) {
      const receiver = profile(likes, dislikes);
      for (const budget of BUDGETS) {
        const items = filterCatalog(catalog, receiver, budget);
        expect(items.length, `${likes.join('/')} @ ${budget}`).toBeGreaterThanOrEqual(3);
        for (const p of items) {
          expect(likes).toContain(p.category);
          expect(dislikes).not.toContain(p.category);
          expect(p.priceInr).toBeLessThanOrEqual(budget);
        }
        const ideas = suggestGifts(catalog, receiver, budget);
        expect(ideas.length, `${likes.join('/')} @ ${budget}`).toBeGreaterThanOrEqual(3);
        expect(ideas.length).toBeLessThanOrEqual(5);
      }
    }
    // the real advisor too, for a spread of combinations
    for (const { likes, dislikes } of combos.filter((_, i) => i % 11 === 0)) {
      for (const budget of [300, 450, 1000]) {
        const ideas = await advisor.suggest({
          catalog,
          receiver: profile(likes, dislikes),
          budgetInr: budget,
        });
        expect(ideas.length).toBeGreaterThanOrEqual(3);
        for (const { product } of ideas) expect(product.priceInr).toBeLessThanOrEqual(budget);
      }
    }
    // 220 combinations x ~40 budgets is heavy on a busy machine, so this test gets a long timeout.
  }, 60_000);

  it('shows why the floor is needed: just below 249 a tech-gadgets fan can have fewer than 3', () => {
    const receiver = profile(['Tech gadgets', 'Books', 'Games'], ['Fashion', 'Plants', 'Handmade']);
    expect(filterCatalog(catalog, receiver, 248).length).toBe(2); // tech starts at 249
    expect(filterCatalog(catalog, receiver, 199).length).toBe(2);
    expect(filterCatalog(catalog, receiver, 300).length).toBeGreaterThanOrEqual(3);
  });
});

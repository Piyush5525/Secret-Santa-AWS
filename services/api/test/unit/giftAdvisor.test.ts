import { describe, expect, it } from 'vitest';
import { CATEGORIES, INTEREST_TAGS, type Category } from '@sss/shared';
import { mulberry32, shuffle } from '@sss/core';
import { LocalGiftAdvisor } from '../../src/adapters/local/localGiftAdvisor';
import { loadProducts } from '../../../../seed/catalog';

const catalog = loadProducts();
const advisor = new LocalGiftAdvisor();

const receiver = (over: Partial<Parameters<LocalGiftAdvisor['suggest']>[0]['receiver']> = {}) => ({
  likes: ['Books', 'Games', 'Music'] as string[],
  dislikes: ['Fashion', 'Plants', 'Handmade'] as string[],
  interestTags: [] as string[],
  wishlistIds: [] as string[],
  ...over,
});

describe('LocalGiftAdvisor', () => {
  it('returns 3 to 5 ideas for a normal receiver, each with a "why"', async () => {
    const ideas = await advisor.suggest({ catalog, receiver: receiver(), budgetInr: 1000 });
    expect(ideas.length).toBeGreaterThanOrEqual(3);
    expect(ideas.length).toBeLessThanOrEqual(5);
    for (const idea of ideas) {
      expect(idea.why.length).toBeGreaterThan(10);
      expect(idea.why).toContain('₹1000'); // mentions the budget (or favourite category)
    }
  });

  it('never suggests a disliked-category or over-budget product, for any profile or budget', async () => {
    const rng = mulberry32(606);
    for (let i = 0; i < 400; i++) {
      const picks = shuffle(CATEGORIES, rng) as Category[];
      const likes = picks.slice(0, 3);
      const dislikes = picks.slice(3, 6);
      const budget = [199, 250, 400, 500, 700, 1000, 1499, 2000][Math.floor(rng() * 8)]!;
      const tags = shuffle(INTEREST_TAGS, rng).slice(0, 3);
      const wish = shuffle(catalog, rng)
        .slice(0, 4)
        .map((p) => p.productId); // wishlists may even contain disliked or pricey products
      const ideas = await advisor.suggest({
        catalog,
        receiver: { likes, dislikes, interestTags: tags, wishlistIds: wish },
        budgetInr: budget,
      });
      expect(ideas.length).toBeLessThanOrEqual(5);
      for (const { product, why } of ideas) {
        expect(dislikes).not.toContain(product.category);
        expect(likes).toContain(product.category);
        expect(product.priceInr).toBeLessThanOrEqual(budget);
        expect(why.length).toBeGreaterThan(0);
      }
    }
  });

  it('puts a wishlist item first and says so', async () => {
    const wish = catalog.find((p) => p.category === 'Music' && p.priceInr === 649)!;
    const ideas = await advisor.suggest({
      catalog,
      receiver: receiver({ wishlistIds: [wish.productId] }),
      budgetInr: 1000,
    });
    expect(ideas[0]!.product.productId).toBe(wish.productId);
    expect(ideas[0]!.why).toMatch(/wishlist/i);
  });

  it('mentions a shared interest when there is one', async () => {
    const ideas = await advisor.suggest({
      catalog,
      receiver: receiver({
        likes: ['Food and chocolates', 'Books', 'Games'],
        interestTags: ['coffee'],
      }),
      budgetInr: 1000,
    });
    expect(ideas[0]!.why).toBe('Matches their love of coffee and fits your ₹1000 budget.');
  });

  it('respects the limit and returns nothing when nothing is allowed', async () => {
    expect(
      await advisor.suggest({ catalog, receiver: receiver(), budgetInr: 1000, limit: 2 }),
    ).toHaveLength(2);
    expect(await advisor.suggest({ catalog, receiver: receiver(), budgetInr: 100 })).toEqual([]);
    expect(await advisor.suggest({ catalog: [], receiver: receiver(), budgetInr: 1000 })).toEqual(
      [],
    );
  });

  it('is stable: the same input always gives the same ideas', async () => {
    const input = { catalog, receiver: receiver({ interestTags: ['reading'] }), budgetInr: 800 };
    expect(await advisor.suggest(input)).toEqual(await advisor.suggest(input));
  });

  it('never puts names, cities or emails in a "why"', async () => {
    const ideas = await advisor.suggest({
      catalog,
      receiver: receiver({ interestTags: ['reading'] }),
      budgetInr: 1000,
    });
    for (const { why } of ideas) expect(why).not.toMatch(/@|Delhi|Pune|Mumbai|Person\d/);
  });
});

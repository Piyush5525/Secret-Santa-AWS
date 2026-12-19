import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Product } from '@sss/shared';
import { loadProducts } from '../../../seed/catalog';
import type { GiftAdvisor, GiftIdea } from '../src/ports/giftAdvisor';
import { createTestApi, type TestApi } from './harness';

let api: TestApi;
let ev: Awaited<ReturnType<TestApi['drawnEvent']>>;
const products = loadProducts();

beforeAll(async () => {
  api = await createTestApi();
  ev = await api.drawnEvent(4);
});
afterAll(() => api.cleanup());

const original = () => api.ctx.giftAdvisor;
let backup: GiftAdvisor;
beforeAll(() => {
  backup = original();
});

async function ideasFor(index: number) {
  const user = ev.users[index]!;
  const match = await api.call('GET', `/events/${ev.eventId}/me/match`, { token: user.token });
  const res = await api.call('GET', `/events/${ev.eventId}/me/suggestions`, { token: user.token });
  return {
    res,
    likes: match.body.receiver.likes as string[],
    dislikes: match.body.receiver.dislikes as string[],
  };
}

/** An advisor that tries to slip in everything it should not (a stand-in for a misbehaving AI). */
class BadAdvisor implements GiftAdvisor {
  constructor(
    private readonly make: (
      catalog: readonly Product[],
      likes: readonly string[],
      dislikes: readonly string[],
    ) => GiftIdea[],
  ) {}
  async suggest(input: Parameters<GiftAdvisor['suggest']>[0]) {
    return this.make(input.catalog, input.receiver.likes, input.receiver.dislikes);
  }
}

describe('GET /events/:id/me/suggestions backstop', () => {
  it('works with the normal advisor', async () => {
    api.ctx.giftAdvisor = backup;
    const { res } = await ideasFor(1);
    expect(res.status).toBe(200);
    expect(res.body.ideas.length).toBeGreaterThanOrEqual(3);
  });

  it('drops disliked, not-liked, over-budget, unknown and duplicate suggestions from any advisor', async () => {
    api.ctx.giftAdvisor = new BadAdvisor((catalog, likes, dislikes) => {
      const bad: GiftIdea[] = [];
      const disliked = catalog.find((p) => dislikes.includes(p.category))!;
      const neutral = catalog.find(
        (p) => !likes.includes(p.category) && !dislikes.includes(p.category),
      )!;
      const pricey = catalog.find((p) => likes.includes(p.category) && p.priceInr > 1000)!;
      const good = catalog.find(
        (p) => likes.includes(p.category) && p.priceInr >= 400 && p.priceInr <= 1000,
      )!;
      bad.push({ product: disliked, why: 'Totally disliked' });
      bad.push({ product: neutral, why: 'Not liked' });
      bad.push({ product: pricey, why: 'Too pricey' });
      bad.push({
        product: { ...good, productId: 'fake-1', title: 'Fabricated Gift' },
        why: 'Not in the catalog',
      });
      bad.push({ product: good, why: 'A real good one' });
      bad.push({ product: good, why: 'The same one again' });
      return bad;
    });
    // the local scorer tops the list up, because only one valid idea survived
    const { res, likes, dislikes } = await ideasFor(1);
    expect(res.status).toBe(200);
    const ideas = res.body.ideas;
    expect(ideas.length).toBeGreaterThanOrEqual(3);
    expect(ideas.length).toBeLessThanOrEqual(5);
    const ids = ideas.map((i: { product: { productId: string } }) => i.product.productId);
    expect(new Set(ids).size).toBe(ids.length);
    for (const { product, why } of ideas) {
      expect(dislikes).not.toContain(product.category);
      expect(likes).toContain(product.category);
      expect(product.priceInr).toBeLessThanOrEqual(1000);
      expect(products.some((p) => p.productId === product.productId)).toBe(true);
      expect(product.title).not.toBe('Fabricated Gift');
      expect(why).not.toMatch(/Totally disliked|Not liked|Too pricey|Not in the catalog/);
    }
    expect(res.raw).not.toContain('fake-1');
    expect(ideas[0].why).toBe('A real good one'); // the advisor's valid pick keeps its place and its "why"
  });

  it('replaces an empty or oversized "why" and survives an advisor that returns junk', async () => {
    api.ctx.giftAdvisor = new BadAdvisor((catalog, likes) => {
      const good = catalog.filter(
        (p) => likes.includes(p.category) && p.priceInr >= 400 && p.priceInr <= 1000,
      );
      return [
        { product: good[0]!, why: '' },
        { product: good[1]!, why: 'x'.repeat(5000) },
        { product: good[2]!, why: 42 as never },
        { product: undefined as never, why: 'no product' },
        null as never,
      ].filter(Boolean) as GiftIdea[];
    });
    const { res } = await ideasFor(2);
    expect(res.status).toBe(200);
    expect(res.body.ideas).toHaveLength(3);
    for (const idea of res.body.ideas) {
      expect(idea.why).toBe('A thoughtful pick that fits your budget.');
      expect(idea.why.length).toBeLessThan(200);
    }
  });

  it('falls back to the local scorer when the advisor fails', async () => {
    api.ctx.giftAdvisor = {
      async suggest() {
        throw new Error('the AI service is down');
      },
    };
    const { res } = await ideasFor(3);
    expect(res.status).toBe(200);
    expect(res.body.ideas.length).toBeGreaterThanOrEqual(3);
    expect(api.logs.some((l) => l === '[error] giftAdvisor failed Error')).toBe(true);
    expect(api.logs.join('\n')).not.toContain('the AI service is down'); // only the error type is logged
    api.ctx.giftAdvisor = backup;
  });

  it('is for members who have a match', async () => {
    api.ctx.giftAdvisor = backup;
    const outsider = await api.login();
    expect(
      (await api.call('GET', `/events/${ev.eventId}/me/suggestions`, { token: outsider.token }))
        .status,
    ).toBe(403);
    expect((await api.call('GET', `/events/${ev.eventId}/me/suggestions`)).status).toBe(401);
  });
});

describe('notification texts through the API', () => {
  it('uses the writer: festive, short, and never naming anyone', async () => {
    api.ctx.giftAdvisor = backup;
    const texts = new Set<string>();
    for (const u of ev.users) {
      const n = await api.call('GET', '/me/notifications', { token: u.token });
      for (const x of n.body.notifications) texts.add(x.text);
      expect(n.raw).not.toMatch(/Person\d|Secret Lane|@/);
    }
    for (const t of texts) expect(t.split(/\s+/).length).toBeLessThanOrEqual(25);
    expect(texts.size).toBeGreaterThan(0);
  });
});

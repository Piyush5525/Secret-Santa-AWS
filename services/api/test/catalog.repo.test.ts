import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { CATEGORIES, INTEREST_TAGS } from '@sss/shared';
import { IMAGES_DIR, loadProducts, writeProductImages } from '../../../seed/catalog';
import { productSvg } from '../../../seed/svg';
import { createClients, ensureTable } from '../src/repo';
import { createTestRepo, TEST_DB } from './helpers';

const products = loadProducts();

describe('seed catalog data', () => {
  it('has 60 products, 5 per category, priced between 199 and 1499', () => {
    expect(products).toHaveLength(60);
    for (const category of CATEGORIES) {
      const inCategory = products.filter((p) => p.category === category);
      expect(inCategory).toHaveLength(5);
      // enough products in the 400-1000 band for the demo budget of 1000
      expect(
        inCategory.filter((p) => p.priceInr >= 400 && p.priceInr <= 1000).length,
      ).toBeGreaterThanOrEqual(3);
    }
    for (const p of products) {
      expect(p.priceInr).toBeGreaterThanOrEqual(199);
      expect(p.priceInr).toBeLessThanOrEqual(1499);
    }
  });

  it('uses unique ids, only known tags, and local image paths', () => {
    expect(new Set(products.map((p) => p.productId)).size).toBe(60);
    for (const p of products) {
      expect(p.tags.length).toBeGreaterThan(0);
      for (const t of p.tags) expect(INTEREST_TAGS as readonly string[]).toContain(t);
      expect(p.imagePath).toBe(`/images/${p.productId}.svg`);
    }
  });

  it('writes one self-contained SVG per product (no outside image hosts)', () => {
    expect(writeProductImages(products)).toBe(60);
    for (const p of products) {
      const file = join(IMAGES_DIR, `${p.productId}.svg`);
      expect(existsSync(file)).toBe(true);
      const svg = readFileSync(file, 'utf8');
      expect(svg.startsWith('<svg')).toBe(true);
      expect(svg).toContain(`₹${p.priceInr}`);
      // the only URL allowed is the SVG namespace
      expect(svg.replace('http://www.w3.org/2000/svg', '')).not.toMatch(/https?:/);
      expect(svg).not.toContain('<image');
    }
  });

  it('escapes special characters in titles', () => {
    const svg = productSvg({ ...products[0]!, title: 'Tom & Jerry <Mug> "Set"' });
    expect(svg).toContain('Tom &amp; Jerry &lt;Mug&gt;');
    expect(svg).not.toContain('<Mug>');
  });
});

describe('catalog in DynamoDB', () => {
  let ctx: Awaited<ReturnType<typeof createTestRepo>>;

  beforeAll(async () => {
    ctx = await createTestRepo();
    await ctx.repo.putProducts(products);
  });
  afterAll(() => ctx.cleanup());

  it('creates the table idempotently', async () => {
    const { raw } = createClients({ ...TEST_DB, tableName: ctx.tableName });
    expect(await ensureTable(raw, ctx.tableName)).toBe(false); // already there
  });

  it('listProducts returns all 60', async () => {
    const all = await ctx.repo.listProducts();
    expect(all).toHaveLength(60);
    expect(all.map((p) => p.productId).sort()).toEqual(products.map((p) => p.productId).sort());
  });

  it('listProductsByCategory returns exactly that category, nothing else', async () => {
    for (const category of CATEGORIES) {
      const result = await ctx.repo.listProductsByCategory(category);
      expect(result).toHaveLength(5);
      expect(result.every((p) => p.category === category)).toBe(true);
      expect(result.map((p) => p.productId).sort()).toEqual(
        products
          .filter((p) => p.category === category)
          .map((p) => p.productId)
          .sort(),
      );
    }
    expect(await ctx.repo.listProductsByCategory('Nonsense')).toEqual([]);
  });

  it('returns whole products without key or index attributes', async () => {
    const book = await ctx.repo.getProduct('books-01');
    expect(book).toEqual(products.find((p) => p.productId === 'books-01'));
    expect(Object.keys(book!)).not.toContain('PK');
    expect(Object.keys(book!)).not.toContain('GSI1PK');
  });

  it('getProducts keeps the order asked for, skips unknown ids and de-duplicates', async () => {
    const result = await ctx.repo.getProducts(['music-02', 'nope', 'books-01', 'music-02']);
    expect(result.map((p) => p.productId)).toEqual(['music-02', 'books-01']);
    expect(await ctx.repo.getProduct('nope')).toBeNull();
  });
});

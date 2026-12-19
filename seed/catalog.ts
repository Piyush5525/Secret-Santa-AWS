import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Product } from '@sss/shared';
import { productSvg } from './svg';

const SEED_DIR = dirname(fileURLToPath(import.meta.url));

export const IMAGES_DIR = join(SEED_DIR, 'images');

export function loadProducts(): Product[] {
  return JSON.parse(readFileSync(join(SEED_DIR, 'products.json'), 'utf8')) as Product[];
}

/** Writes one SVG per product into seed/images/. Returns how many files were written. */
export function writeProductImages(products: Product[]): number {
  mkdirSync(IMAGES_DIR, { recursive: true });
  for (const p of products) writeFileSync(join(IMAGES_DIR, `${p.productId}.svg`), productSvg(p));
  return products.length;
}

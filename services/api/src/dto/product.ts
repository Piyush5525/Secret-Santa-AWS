import type { Product, ProductDto } from '@sss/shared';

/** Whitelist mapper: copies exactly these fields. `imageUrl` is served by GET /images/:file. */
export function toProductDto(p: Product): ProductDto {
  return {
    productId: p.productId,
    title: p.title,
    category: p.category,
    priceInr: p.priceInr,
    imageUrl: p.imagePath,
    tags: [...p.tags],
  };
}

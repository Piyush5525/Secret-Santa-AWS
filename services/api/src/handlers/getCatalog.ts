import { toProductDto } from '../dto/product';
import { ok } from '../http';
import { userRoute } from '../route';

/** GET /catalog: every product, for the wishlist picker. */
export const getCatalog = userRoute('getCatalog', async ({ ctx }) => {
  const products = await ctx.repo.listProducts();
  return ok({ products: products.map(toProductDto) });
});

import { AppError, validateWishlist } from '@sss/shared';
import { toProductDto } from '../dto/product';
import { ok } from '../http';
import { userRoute } from '../route';
import { param, requireMember } from '../services/access';

/** PUT /events/:id/me/wishlist: up to 10 products from our catalog. Replaces the old list. */
export const putWishlist = userRoute('putWishlist', async ({ ctx, user, params, body }) => {
  const { member } = await requireMember(ctx, user, param(params, 'id'));
  const productIds = validateWishlist(body);
  const products = await ctx.repo.getProducts(productIds);
  if (products.length !== productIds.length) {
    throw new AppError('VALIDATION_ERROR', 'Some of those products are not in the catalog.', {
      fields: { productIds: 'Pick products from the catalog.' },
    });
  }
  await ctx.repo.setWishlist(member.memberId, productIds, ctx.now().toISOString());
  return ok({ products: products.map(toProductDto) });
});

import { filterCatalog } from '@sss/core';
import { toProductDto } from '../dto/product';
import { ok } from '../http';
import { userRoute } from '../route';
import { param, requireMember } from '../services/access';
import { loadMyReceiver } from '../services/receiver';

/** GET /events/:id/me/catalog: only products my receiver likes, within the budget (best first). */
export const getMyCatalog = userRoute('getMyCatalog', async ({ ctx, user, params }) => {
  const { event, member } = await requireMember(ctx, user, param(params, 'id'));
  const mine = await loadMyReceiver(ctx, event, member);
  const catalog = await ctx.repo.listProducts();
  const products = filterCatalog(catalog, mine.profile, event.budgetInr);
  return ok({ products: products.map(toProductDto) });
});

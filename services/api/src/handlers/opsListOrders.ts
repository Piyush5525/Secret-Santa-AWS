import { toOpsOrderDto } from '../dto/ops';
import { ok } from '../http';
import { opsRoute } from '../route';

/**
 * GET /ops/orders: every active order with where to ship and what. No giver info, no event.
 * Cancelled orders are not listed. The addresses are only returned, never logged.
 */
export const opsListOrders = opsRoute('opsListOrders', async ({ ctx }) => {
  const summaries = await ctx.repo.listAllOrders();
  const [orders, products] = await Promise.all([
    ctx.repo.getOrders(summaries.map((s) => s.orderId)),
    ctx.repo.getProducts(summaries.map((s) => s.productId)),
  ]);
  const productById = new Map(products.map((p) => [p.productId, p]));
  const rows = orders.flatMap((o) => {
    const product = productById.get(o.productId);
    return product ? [toOpsOrderDto(o, product)] : [];
  });
  rows.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  return ok({ orders: rows });
});

import { AppError, type OrderStatus } from '@sss/shared';
import { bodyObject, ok } from '../http';
import { opsRoute } from '../route';
import { param } from '../services/access';
import { advanceOrder } from '../services/orders';

const STATUSES = ['PLACED', 'PACKED', 'SHIPPED', 'DELIVERED', 'CANCELLED'];

/**
 * POST /ops/orders/:orderId/status: moves an order one step forward (PLACED -> PACKED -> SHIPPED
 * -> DELIVERED). The body may name the status you expect next; it is optional.
 */
export const opsAdvanceOrder = opsRoute('opsAdvanceOrder', async ({ ctx, params, body }) => {
  const { status } = bodyObject(body);
  if (status !== undefined && (typeof status !== 'string' || !STATUSES.includes(status))) {
    throw new AppError('VALIDATION_ERROR', 'Unknown status.', {
      fields: { status: 'Unknown status.' },
    });
  }
  const order = await advanceOrder(
    ctx,
    param(params, 'orderId'),
    status as OrderStatus | undefined,
  );
  return ok({ orderId: order.orderId, status: order.status });
});

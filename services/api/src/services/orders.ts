import { AppError, type NotificationRecord, type OrderRecord, type OrderStatus } from '@sss/shared';
import type { Context } from '../context';
import { RepoConflict } from '../ports/repository';
import { buildNotification } from './notify';

/** The only legal moves: PLACED -> PACKED -> SHIPPED -> DELIVERED. */
export const NEXT_STATUS: Record<OrderStatus, OrderStatus | null> = {
  PLACED: 'PACKED',
  PACKED: 'SHIPPED',
  SHIPPED: 'DELIVERED',
  DELIVERED: null,
  CANCELLED: null,
};

/**
 * Moves an order one step forward and notifies. Used by the ops screen and the fulfilment
 * simulator job. The receiver hears nothing when the order is placed. They are told "on its way"
 * when it is PACKED, "heading your way" at SHIPPED and "arrived" at DELIVERED, so none of it is
 * tied to the Santa's own click. Their messages never mention the product or the giver.
 */
export async function advanceOrder(
  ctx: Context,
  orderId: string,
  requested?: OrderStatus,
): Promise<OrderRecord> {
  const order = await ctx.repo.getOrder(orderId);
  if (!order) throw new AppError('NOT_FOUND', 'Order not found.');
  const next = NEXT_STATUS[order.status];
  if (!next) throw new AppError('ORDER_LOCKED', 'This order cannot move any further.');
  if (requested && requested !== next) {
    throw new AppError('VALIDATION_ERROR', `The next status for this order is ${next}.`, {
      fields: { status: `Must be ${next}.` },
    });
  }

  const notifications: NotificationRecord[] = [];
  const toGiver = (kind: 'ORDER_PACKED' | 'ORDER_SHIPPED' | 'ORDER_DELIVERED') =>
    buildNotification(ctx, order.giverId, kind).then((n) => notifications.push(n));
  const toReceiver = (kind: 'GIFT_ON_ITS_WAY' | 'GIFT_SHIPPED' | 'GIFT_ARRIVED') =>
    buildNotification(ctx, order.receiverId, kind).then((n) => notifications.push(n));

  if (next === 'PACKED') {
    await toGiver('ORDER_PACKED');
    await toReceiver('GIFT_ON_ITS_WAY');
  }
  if (next === 'SHIPPED') {
    await toGiver('ORDER_SHIPPED');
    await toReceiver('GIFT_SHIPPED');
  }
  if (next === 'DELIVERED') {
    await toGiver('ORDER_DELIVERED');
    await toReceiver('GIFT_ARRIVED');
  }

  try {
    await ctx.repo.updateOrderStatus(
      orderId,
      order.status,
      next,
      ctx.now().toISOString(),
      notifications,
    );
  } catch (err) {
    if (err instanceof RepoConflict) {
      throw new AppError('ORDER_LOCKED', 'This order just changed. Please refresh and try again.');
    }
    throw err;
  }
  return { ...order, status: next };
}

import type { OpsOrderDto, OrderRecord, Product } from '@sss/shared';
import { toProductDto } from './product';

export const PARCEL_LABEL = 'From: Secret Santa, Sorted';

/**
 * What the fulfilment team sees: where to send what. The giver, the receiver's id and the event
 * are deliberately not copied, so ops cannot tell who is gifting whom.
 */
export function toOpsOrderDto(order: OrderRecord, product: Product): OpsOrderDto {
  return {
    orderId: order.orderId,
    status: order.status,
    createdAt: order.createdAt,
    parcelLabel: PARCEL_LABEL,
    shipTo: {
      realName: order.shipTo.realName,
      city: order.shipTo.city,
      state: order.shipTo.state,
      address: order.shipTo.address,
      pincode: order.shipTo.pincode,
      phone: order.shipTo.phone,
    },
    product: toProductDto(product),
  };
}

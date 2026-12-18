import { AppError } from '@sss/shared';
import type { Context } from '../context';
import { advanceOrder, NEXT_STATUS } from '../services/orders';

/** How long an order waits in each status before the simulator moves it on. */
export const STEP_MS = { demo: 30_000, real: 24 * 60 * 60 * 1000 } as const;

/**
 * The pretend delivery company. Each run moves every order that has waited long enough one step
 * forward: PLACED -> PACKED -> SHIPPED -> DELIVERED (demo: 30 seconds per step, real: 1 day).
 * The giver and the receiver are notified at each step by `advanceOrder`; the receiver's messages
 * never mention the product until it is delivered.
 *
 * It is a plain function over the context, so it can run from a `setInterval` today and from a
 * scheduled AWS function later. One order failing never stops the others. Logs carry order ids only.
 */
export async function runFulfilmentSimulator(ctx: Context): Promise<{ advanced: number }> {
  const stepMs = STEP_MS[ctx.config.fulfilmentSpeed];
  const nowMs = ctx.now().getTime();

  // The index only knows ids and status; the full orders say when each last changed.
  const pending = (await ctx.repo.listAllOrders()).filter((o) => NEXT_STATUS[o.status] !== null);
  const orders = await ctx.repo.getOrders(pending.map((o) => o.orderId));

  let advanced = 0;
  for (const order of orders) {
    const lastChange = Date.parse(order.history.at(-1)?.at ?? order.createdAt);
    if (nowMs - lastChange < stepMs) continue;
    try {
      const moved = await advanceOrder(ctx, order.orderId); // one step per run, never several
      advanced++;
      ctx.log(`[fulfilment] order=${moved.orderId} ${order.status} -> ${moved.status}`);
    } catch (err) {
      // ORDER_LOCKED means someone (ops) moved it first: not an error.
      if (err instanceof AppError && err.code === 'ORDER_LOCKED') continue;
      ctx.log(
        `[error] fulfilment order=${order.orderId} ${err instanceof Error ? err.name : 'unknown'}`,
      );
    }
  }
  return { advanced };
}

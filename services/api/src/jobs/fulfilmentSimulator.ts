import { AppError, type OrderRecord } from '@sss/shared';
import type { Context } from '../context';
import { advanceOrder, NEXT_STATUS } from '../services/orders';
import { MAX_TEASES, nextTeaseAt, pickTease, teaseHtml } from '../services/teasers';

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
    await sendTeaseIfDue(ctx, order);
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

/**
 * A playful, anonymous teaser mail to the receiver at a random time while their gift is still on
 * its way. It stops for good once the order is delivered (or cancelled), and after a few mails.
 * Failing to email never blocks the order: the next try is simply scheduled later.
 */
async function sendTeaseIfDue(ctx: Context, order: OrderRecord): Promise<void> {
  if (order.status === 'DELIVERED' || order.status === 'CANCELLED') return;
  if (!order.nextTeaseAt || Date.parse(order.nextTeaseAt) > ctx.now().getTime()) return;
  let sent = false;
  try {
    if ((order.teaseCount ?? 0) < MAX_TEASES) {
      const member = await ctx.repo.getMember(order.eventId, order.receiverId);
      const email = member && member.status === 'ACTIVE' ? await ctx.repo.getUserEmail(member.userId) : null;
      if (email) {
        const t = pickTease();
        await ctx.mailer.send({
          to: email,
          subject: t.subject,
          text: `${t.lines.join('\n\n')}\n\nOpen the app: ${ctx.config.webOrigin}\n\n(You will stop getting these the moment your parcel arrives.)`,
          html: teaseHtml(t, ctx.config.webOrigin),
          kind: 'GENERAL',
        });
        sent = true;
      }
    }
  } catch {
    ctx.log(`[error] tease order=${order.orderId}`);
  }
  // Even with no email on file, schedule again so a later login still gets its teasers.
  await ctx.repo.setOrderTease(
    order.orderId,
    (order.teaseCount ?? 0) + (sent ? 1 : 0) >= MAX_TEASES ? '9999-12-31T00:00:00.000Z' : nextTeaseAt(ctx),
    sent,
  );
}

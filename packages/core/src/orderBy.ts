import { OTHER_CITY } from '@sss/shared';

export interface Location {
  city: string;
  state: string;
}

export const PACKING_DAYS = 1;

const norm = (s: string) => s.trim().toLowerCase();

/**
 * 7.4 Delivery days for one giver-receiver pair:
 * 2 same city, 4 same state, 6 different state, plus 1 packing day.
 * "Other" is never treated as the same city (two different towns can both be "Other").
 */
export function deliveryDays(from: Location, to: Location): number {
  const sameState = norm(from.state) === norm(to.state);
  const sameCity =
    sameState && norm(from.city) === norm(to.city) && norm(from.city) !== norm(OTHER_CITY);
  const transit = sameCity ? 2 : sameState ? 4 : 6;
  return transit + PACKING_DAYS;
}

/** Adds days to a YYYY-MM-DD date (UTC maths, so no daylight-saving surprises). */
export function addDays(date: string, days: number): string {
  const [y, m, d] = date.split('-').map(Number) as [number, number, number];
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

export interface OrderByInput {
  /** YYYY-MM-DD */
  giftDay: string;
  /** Every giver -> receiver pair, as locations. */
  pairs: ReadonlyArray<{ from: Location; to: Location }>;
  /** YYYY-MM-DD, "today" in the event's timezone. Injected so tests are deterministic. */
  today: string;
}

export interface OrderByResult {
  /** The ONE order-by date for the whole event. Per-pair days are never returned. */
  orderBy: string;
  /** True when the date had to be pushed to tomorrow because gift day is too close. */
  tight: boolean;
}

/** Event orderBy = giftDay minus the maximum delivery time over all pairs. */
export function computeOrderBy({ giftDay, pairs, today }: OrderByInput): OrderByResult {
  const worst = pairs.reduce((max, p) => Math.max(max, deliveryDays(p.from, p.to)), 0);
  const orderBy = addDays(giftDay, -worst);
  if (orderBy < today) return { orderBy: addDays(today, 1), tight: true };
  return { orderBy, tight: false };
}

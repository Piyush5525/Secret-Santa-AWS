/**
 * Day-only date helpers. The API never sends a time of day for anything a person sees, and the
 * UI must never invent one, so everything here works on YYYY-MM-DD strings.
 */

/** Today in India time as YYYY-MM-DD. */
export function todayIST(): string {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date());
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? '';
  return `${get('year')}-${get('month')}-${get('day')}`;
}

const toUTC = (day: string) => {
  const [y, m, d] = day.split('-').map(Number);
  return Date.UTC(y, (m ?? 1) - 1, d ?? 1);
};

/** Whole days from today (India) until `day`. Negative when it has passed. */
export function daysUntil(day: string): number {
  return Math.round((toUTC(day) - toUTC(todayIST())) / 86_400_000);
}

/** "Fri, 25 Dec" */
export function formatDay(day: string | null | undefined, withYear = false): string {
  if (!day) return '';
  return new Intl.DateTimeFormat('en-IN', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    ...(withYear ? { year: 'numeric' } : {}),
    timeZone: 'UTC',
  }).format(new Date(toUTC(day)));
}

/** "Today", "Tomorrow", "In 6 days", "3 days ago" */
export function relativeDay(day: string): string {
  const n = daysUntil(day);
  if (n === 0) return 'Today';
  if (n === 1) return 'Tomorrow';
  if (n === -1) return 'Yesterday';
  return n > 0 ? `In ${n} days` : `${-n} days ago`;
}

export const inr = (n: number) => `₹${n.toLocaleString('en-IN')}`;

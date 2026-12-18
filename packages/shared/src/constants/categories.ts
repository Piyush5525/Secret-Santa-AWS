/** The 12 fixed gift categories. Likes, dislikes and products all use these exact strings. */
export const CATEGORIES = [
  'Books',
  'Tech gadgets',
  'Fashion',
  'Beauty and skincare',
  'Home decor',
  'Stationery',
  'Food and chocolates',
  'Fitness',
  'Music',
  'Games',
  'Plants',
  'Handmade',
] as const;

export type Category = (typeof CATEGORIES)[number];

export function isCategory(value: unknown): value is Category {
  return typeof value === 'string' && (CATEGORIES as readonly string[]).includes(value);
}

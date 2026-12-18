export const INTEREST_TAGS = [
  'reading',
  'coffee',
  'tea',
  'travel',
  'cricket',
  'football',
  'gaming',
  'anime',
  'cooking',
  'baking',
  'painting',
  'photography',
  'music',
  'guitar',
  'dance',
  'yoga',
  'gym',
  'gardening',
  'pets',
  'movies',
  'k-drama',
  'coding',
  'fashion',
  'skincare',
  'candles',
  'journaling',
  'board games',
  'puzzles',
  'sneakers',
  'minimalism',
] as const;

export type InterestTag = (typeof INTEREST_TAGS)[number];

export function isInterestTag(value: unknown): value is InterestTag {
  return typeof value === 'string' && (INTEREST_TAGS as readonly string[]).includes(value);
}

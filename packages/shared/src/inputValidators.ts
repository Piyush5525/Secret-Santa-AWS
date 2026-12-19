/**
 * Hand-written request validators (no validation library).
 * Each one returns clean, trimmed data or throws VALIDATION_ERROR listing which fields are wrong.
 * Error details name the fields only, never the values that were sent.
 */
import { isCategory, type Category } from './constants/categories';
import { CITIES, INDIAN_STATES, OTHER_CITY } from './constants/cities';
import { isInterestTag, type InterestTag } from './constants/interestTags';
import { isReactionId } from './constants/reactions';
import { AppError } from './errors';
import type { Preferences, PrivateInfo } from './types';

type Fields = Record<string, string>;

function reject(fields: Fields): never {
  throw new AppError('VALIDATION_ERROR', 'Some fields need attention.', { fields });
}

function asObject(input: unknown): Record<string, unknown> {
  if (typeof input !== 'object' || input === null || Array.isArray(input)) {
    reject({ body: 'Send a JSON object.' });
  }
  return input as Record<string, unknown>;
}

/** Trimmed string within a length range, or null. */
function text(value: unknown, min: number, max: number): string | null {
  if (typeof value !== 'string') return null;
  const s = value.trim();
  // eslint-disable-next-line no-control-regex
  if (s.length < min || s.length > max || /[\u0000-\u001f]/.test(s)) return null;
  return s;
}

export function isIsoDate(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const d = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
}

function uniqueList<T>(
  value: unknown,
  ok: (x: unknown) => x is T,
  min: number,
  max: number,
): T[] | null {
  if (!Array.isArray(value) || value.length < min || value.length > max) return null;
  if (!value.every(ok) || new Set(value).size !== value.length) return null;
  return value as T[];
}

/* ------------------------------ events ------------------------------ */

/**
 * The cheapest product in every category costs ₹199 or ₹249, so with a budget of at least ₹300 a
 * receiver who likes any 3 categories always has at least 3 products to choose from.
 */
export const BUDGET_MIN_INR = 300;
export const BUDGET_MAX_INR = 10_000;

export interface CreateEventInput {
  name: string;
  budgetInr: number;
  giftDay: string;
}

/** `today` is YYYY-MM-DD in the event's timezone. The gift day must be after today. */
export function validateCreateEvent(input: unknown, today: string): CreateEventInput {
  const b = asObject(input);
  const f: Fields = {};
  const name = text(b.name, 1, 60);
  if (!name) f.name = 'Give the event a name (1 to 60 characters).';
  const budget = b.budgetInr;
  if (typeof budget !== 'number' || !Number.isInteger(budget)) {
    f.budgetInr = 'Budget must be a whole number of rupees, like 1000.';
  } else if (budget < BUDGET_MIN_INR) {
    f.budgetInr = `The minimum budget is ₹${BUDGET_MIN_INR}, so everyone has enough gifts to choose from.`;
  } else if (budget > BUDGET_MAX_INR) {
    f.budgetInr = `The maximum budget is ₹${BUDGET_MAX_INR}.`;
  }
  const giftDay = b.giftDay;
  if (!isIsoDate(giftDay)) f.giftDay = 'Gift day must look like 2026-12-25.';
  else if (giftDay <= today) f.giftDay = 'Gift day must be in the future.';
  else if (giftDay > `${Number(today.slice(0, 4)) + 1}${today.slice(4)}`) {
    f.giftDay = 'Gift day must be within the next year.';
  }
  if (Object.keys(f).length > 0) reject(f);
  return { name: name!, budgetInr: budget as number, giftDay: giftDay as string };
}

/* ----------------------------- profile ------------------------------ */

function normalizePhone(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  let digits = value.replace(/[\s-]/g, '');
  if (digits.startsWith('+91')) digits = digits.slice(3);
  else if (digits.length === 12 && digits.startsWith('91')) digits = digits.slice(2);
  else if (digits.length === 11 && digits.startsWith('0')) digits = digits.slice(1);
  return /^[6-9]\d{9}$/.test(digits) ? digits : null;
}

export function validateProfile(input: unknown): { info: PrivateInfo; prefs: Preferences } {
  const b = asObject(input);
  const f: Fields = {};

  const realName = text(b.realName, 1, 80);
  if (!realName) f.realName = 'Enter your real name.';

  // City and state: a known city decides its state; "Other" needs a state from the list.
  const cityInput = text(b.city, 1, 60);
  let city = cityInput ?? '';
  let state = '';
  const known = CITIES.find((c) => c.name === cityInput);
  if (known) {
    state = known.state;
  } else if (cityInput === OTHER_CITY) {
    const s = text(b.state, 1, 60);
    if (s && (INDIAN_STATES as readonly string[]).includes(s)) state = s;
    else f.state = 'Pick your state.';
  } else {
    city = '';
    f.city = 'Pick a city from the list, or "Other".';
  }

  const address = text(b.address, 5, 300);
  if (!address) f.address = 'Enter a delivery address (5 to 300 characters).';
  const pincode = typeof b.pincode === 'string' ? b.pincode.trim() : '';
  if (!/^\d{6}$/.test(pincode)) f.pincode = 'Pincode is 6 digits.';
  const phone = normalizePhone(b.phone);
  if (!phone) f.phone = 'Enter a 10-digit Indian mobile number.';

  const likes = uniqueList<Category>(b.likes, isCategory, 3, 3);
  if (!likes) f.likes = 'Pick exactly 3 different categories you like.';
  const dislikes = uniqueList<Category>(b.dislikes, isCategory, 3, 3);
  if (!dislikes) f.dislikes = 'Pick exactly 3 different categories you dislike.';
  if (likes && dislikes && likes.some((c) => dislikes.includes(c))) {
    f.dislikes = 'A category cannot be both liked and disliked.';
  }
  const tagsInput = b.interestTags === undefined ? [] : b.interestTags;
  const interestTags = uniqueList<InterestTag>(tagsInput, isInterestTag, 0, 10);
  if (!interestTags) f.interestTags = 'Pick up to 10 different interest tags from the list.';

  if (Object.keys(f).length > 0) reject(f);
  return {
    info: {
      realName: realName!,
      city,
      state,
      address: address!,
      pincode,
      phone: phone!,
    },
    prefs: { likes: likes!, dislikes: dislikes!, interestTags: interestTags! },
  };
}

export const WISHLIST_MAX = 3;

export function validateWishlist(input: unknown): string[] {
  const b = asObject(input);
  const ids = uniqueList<string>(
    b.productIds,
    (x): x is string => typeof x === 'string' && x.length > 0 && x.length <= 80,
    0,
    WISHLIST_MAX,
  );
  if (!ids) reject({ productIds: `Send up to ${WISHLIST_MAX} different product ids.` });
  return ids!;
}

/* ------------------------------ rules ------------------------------- */

export interface RuleInput {
  fromMemberId: string;
  toMemberId: string;
  twoWay: boolean;
}

export function validateRuleInput(input: unknown): RuleInput {
  const b = asObject(input);
  const f: Fields = {};
  const from = text(b.fromMemberId, 1, 80);
  const to = text(b.toMemberId, 1, 80);
  if (!from) f.fromMemberId = 'Pick the first person.';
  if (!to) f.toMemberId = 'Pick the second person.';
  if (from && to && from === to) f.toMemberId = 'Pick two different people.';
  if (b.twoWay !== undefined && typeof b.twoWay !== 'boolean')
    f.twoWay = 'twoWay must be true or false.';
  if (Object.keys(f).length > 0) reject(f);
  return { fromMemberId: from!, toMemberId: to!, twoWay: b.twoWay === true };
}

/* ------------------------------ orders ------------------------------ */

export function validateProductId(input: unknown): string {
  const b = asObject(input);
  const id = text(b.productId, 1, 80);
  if (!id) reject({ productId: 'Pick a product.' });
  return id!;
}

/** A gift that is not in the catalogue: an Amazon link plus the title, price and category the Santa typed. */
export interface CustomGiftInput {
  amazonUrl: string;
  title: string;
  priceInr: number;
  category: string;
}

export function validateCustomGift(input: unknown): CustomGiftInput {
  const b = asObject(input);
  const f: Fields = {};
  const amazonUrl = normalizeAmazonUrl(b.amazonUrl);
  if (!amazonUrl) f.amazonUrl = 'Paste a link from Amazon (https://...).';
  const title = text(b.title, 3, 80);
  if (!title) f.title = 'Give the gift a name (3 to 80 characters).';
  const price = b.priceInr;
  if (typeof price !== 'number' || !Number.isInteger(price) || price < 1 || price > 100000) {
    f.priceInr = 'Enter the price as whole rupees, like 799.';
  }
  const category = isCategory(b.category) ? b.category : null;
  if (!category) f.category = 'Pick the closest category.';
  if (Object.keys(f).length > 0) reject(f);
  return { amazonUrl: amazonUrl!, title: title!, priceInr: price as number, category: category! };
}

/* ----------------------------- reactions ---------------------------- */

/** `{ reactionId }` and nothing else: the id must be one of the fixed REACTIONS. */
export function validateReaction(input: unknown): string {
  const b = asObject(input);
  const extra = Object.keys(b).filter((k) => k !== 'reactionId');
  if (extra.length > 0) reject({ body: 'Send only a reactionId.' });
  if (typeof b.reactionId !== 'string' || !isReactionId(b.reactionId)) {
    reject({ reactionId: 'Pick one of the reactions.' });
  }
  return b.reactionId as string;
}

/* ------------------------- amazon link and review ------------------------- */

const AMAZON_HOST = /^(www\.|smile\.|m\.)?(amazon\.[a-z]{2,3}(\.[a-z]{2})?|amzn\.(in|to|com|eu|asia)|a\.co)$/i;

/** An https link to Amazon (any country site or a short link), up to 300 characters, or null. */
export function normalizeAmazonUrl(value: unknown): string | null {
  const t = text(value, 10, 300);
  if (t === null) return null;
  let url: URL;
  try {
    url = new URL(t);
  } catch {
    return null;
  }
  if (url.protocol !== 'https:' || url.username || url.password) return null;
  if (!AMAZON_HOST.test(url.hostname)) return null;
  return url.toString();
}

/** Body of PUT /events/:id/me/order/link: { amazonUrl: string | null } (null removes the link). */
export function validateAmazonLink(input: unknown): string | null {
  const body = asObject(input);
  if (body.amazonUrl === null) return null;
  const url = normalizeAmazonUrl(body.amazonUrl);
  if (url === null) reject({ amazonUrl: 'Paste a link from Amazon (https://...).' });
  return url;
}

/** Body of POST .../incoming/review: { rating: 1-5, text?: up to 200 characters }. */
export function validateReview(input: unknown): { rating: number; text?: string } {
  const body = asObject(input);
  const rating = body.rating;
  if (typeof rating !== 'number' || !Number.isInteger(rating) || rating < 1 || rating > 5) {
    reject({ rating: 'Choose 1 to 5 stars.' });
  }
  if (body.text === undefined || body.text === '') return { rating };
  const t = text(body.text, 1, 200);
  if (t === null) reject({ text: 'Keep the review under 200 characters.' });
  return { rating, text: t };
}

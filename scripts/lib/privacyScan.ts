/**
 * The privacy rules of Section 2, as checks that can run over any API response.
 * Used by the privacy test suite and by the end-to-end script.
 */

/** Everything we know about a person in a test, so their data can be searched for. */
export interface Person {
  label: string;
  email: string;
  userId: string;
  memberId: string;
  nickname: string;
  realName: string;
  city: string;
  address: string;
  phone: string;
  pincode: string;
}

/**
 * Private details of everyone except `viewer`, found anywhere in `raw` (a JSON response).
 * `skipCities` is for /constants, which lists every city by design.
 */
export function leaksOf(
  raw: string,
  viewer: Person,
  everyone: readonly Person[],
  options: { skipCities?: boolean; allowNicknames?: readonly string[] } = {},
): string[] {
  const leaks: string[] = [];
  for (const p of everyone) {
    if (p === viewer) continue;
    const fields: Array<[string, string]> = [
      ['realName', p.realName],
      ['address', p.address],
      ['phone', p.phone],
      ['pincode', p.pincode],
      ['email', p.email],
      ['userId', p.userId],
      ['memberId', p.memberId],
    ];
    if (!options.skipCities) fields.push(['city', p.city]);
    for (const [field, value] of fields) {
      if (value && raw.includes(value)) leaks.push(`${p.label}'s ${field}`);
    }
  }
  return leaks;
}

/** Other people's nicknames in `raw`, except the ones listed as allowed (like the receiver's). */
export function nicknamesIn(
  raw: string,
  viewer: Person,
  everyone: readonly Person[],
  allowed: readonly string[] = [],
): string[] {
  return everyone
    .filter((p) => p !== viewer && !allowed.includes(p.nickname) && raw.includes(p.nickname))
    .map((p) => `${p.label}'s nickname`);
}

/** Every key used anywhere in a JSON value. */
export function keysIn(value: unknown, into = new Set<string>()): Set<string> {
  if (Array.isArray(value)) {
    for (const item of value) keysIn(item, into);
  } else if (value && typeof value === 'object') {
    for (const [key, inner] of Object.entries(value)) {
      into.add(key);
      keysIn(inner, into);
    }
  }
  return into;
}

/** Database and identity fields that must never appear in a member-facing response. */
export const MEMBER_FORBIDDEN_KEYS = [
  'PK',
  'SK',
  'GSI1PK',
  'GSI1SK',
  'userId',
  'memberId',
  'giverId',
  'receiverId',
  'threadId',
  'shipTo',
  'history',
  'email',
  // exact-time fields: members only ever get a `date` (see TIME_OF_DAY below)
  'at',
  'createdAt',
  'updatedAt',
] as const;

/**
 * A time of day, like 2026-12-18T10:15:00Z, anywhere in a response. A bare date (2026-12-18) is
 * fine. Exact times could be lined up with someone's action (an order, a chat message) to work
 * out who a receiver's Santa is, so no member-facing response may carry one.
 */
export const TIME_OF_DAY = /\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}/;

export const exactTimesIn = (raw: string): string[] =>
  raw.match(new RegExp(TIME_OF_DAY, 'g')) ?? [];

/** Personal-detail keys: allowed only in a member's OWN profile. */
export const PERSONAL_KEYS = ['realName', 'city', 'state', 'address', 'pincode', 'phone'] as const;

/** Anything that points at a giver or at the draw itself, which a receiver must never see. */
export const GIVER_HINT_KEYS = [
  'giver',
  'giverId',
  'santa',
  'sender',
  'senderId',
  'from',
  'fromId',
] as const;

export interface Recorded {
  viewer: Person;
  /** e.g. "GET /events/:id/me/match" */
  where: string;
  raw: string;
}

/** Checks one member-facing response and returns what is wrong with it (empty = fine). */
export function checkMemberResponse(
  r: Recorded,
  everyone: readonly Person[],
  options: {
    /** Nicknames this response may legitimately contain (own, receiver's, event-chat senders). */
    allowedNicknames?: readonly string[];
    /** Own profile and the join reply may carry personal keys / ids. */
    ownData?: boolean;
    /** Field names this response may have (e.g. the join reply has the member's OWN memberId). */
    allowKeys?: readonly string[];
    skipCities?: boolean;
    skipKeys?: boolean;
  } = {},
): string[] {
  const problems = leaksOf(r.raw, r.viewer, everyone, {
    skipCities: options.skipCities ?? false,
  }).map((l) => `${r.where} as ${r.viewer.label} leaked ${l}`);
  problems.push(
    ...nicknamesIn(r.raw, r.viewer, everyone, options.allowedNicknames).map(
      (l) => `${r.where} as ${r.viewer.label} showed ${l}`,
    ),
  );
  if (!options.skipKeys) {
    for (const t of exactTimesIn(r.raw)) {
      problems.push(`${r.where} as ${r.viewer.label} contains an exact time (${t})`);
    }
    let json: unknown;
    try {
      json = JSON.parse(r.raw);
    } catch {
      json = null;
    }
    const keys = keysIn(json);
    const forbidden: string[] = [...MEMBER_FORBIDDEN_KEYS];
    if (!options.ownData) forbidden.push(...PERSONAL_KEYS);
    for (const key of forbidden) {
      if (options.allowKeys?.includes(key)) continue;
      if (keys.has(key)) problems.push(`${r.where} as ${r.viewer.label} has the field "${key}"`);
    }
  }
  return problems;
}

/**
 * The organizer sees real names and profile status only: no nicknames, cities, addresses, phones,
 * emails, user ids, and nothing about who gives to whom.
 */
export function checkOrganizerResponse(
  r: Recorded,
  everyone: readonly Person[],
  options: { allowMemberIds?: boolean } = {},
): string[] {
  const problems: string[] = [];
  for (const p of everyone) {
    const checks: Array<[string, string]> = [
      ['nickname', p.nickname],
      ['city', p.city],
      ['address', p.address],
      ['phone', p.phone],
      ['pincode', p.pincode],
      ['email', p.email],
      ['userId', p.userId],
    ];
    for (const [field, value] of checks) {
      if (value && r.raw.includes(value))
        problems.push(`${r.where} (organizer) leaked ${p.label}'s ${field}`);
    }
  }
  let keys = new Set<string>();
  try {
    keys = keysIn(JSON.parse(r.raw));
  } catch {
    /* not JSON: nothing more to check */
  }
  const forbidden = [
    'nickname',
    'city',
    'address',
    'phone',
    'pincode',
    'email',
    'userId',
    'giverId',
    'receiverId',
    'threadId',
    'shipTo',
    'assignments',
    'GIVES',
    'GETS',
  ];
  for (const key of forbidden) {
    if (keys.has(key)) problems.push(`${r.where} (organizer) has the field "${key}"`);
  }
  if (!options.allowMemberIds) {
    for (const p of everyone) {
      if (r.raw.includes(p.memberId))
        problems.push(`${r.where} (organizer) has ${p.label}'s memberId`);
    }
  }
  return problems;
}

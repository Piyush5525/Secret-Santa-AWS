/**
 * `npm run docs:api` writes docs/API.md.
 *
 * The examples are NOT typed by hand: this script starts a private copy of the backend (fixed
 * clock, fixed seed), plays a whole event through it with real HTTP calls, and records every
 * request and response it makes. So the document shows exactly what the API sends. The same
 * generator runs inside the test suite (services/api/test/docs.test.ts), which fails if
 * docs/API.md is out of date or if any route is missing from the docs.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ERROR_CODES, ERROR_HTTP_STATUS, type ErrorCode } from '@sss/shared';
import { listRoutes } from '../services/api/src/router';
import { DEMO_FRIENDS } from '../seed/demo';
import { startStack } from './lib/localStack';

/* eslint-disable @typescript-eslint/no-explicit-any */

export const DOCS_PATH = resolve(dirname(fileURLToPath(import.meta.url)), '../docs/API.md');
const PORT = 4300;

/* ------------------------------ what each endpoint is ------------------------------ */

interface EndpointDoc {
  key: string; // "METHOD /pattern", exactly as in the router
  section: string;
  who: string;
  summary: string;
  notes?: string[];
}

const ENDPOINTS: EndpointDoc[] = [
  {
    key: 'POST /auth/start',
    section: 'Login',
    who: 'anyone',
    summary:
      'Sends a 6-digit login code to an email address. Locally the code is printed in the API terminal as `[DEV OTP] email -> 123456`.',
    notes: [
      'One request per email every 30 seconds; faster than that gets `429 RATE_LIMITED` with a `Retry-After` header.',
      'The answer is always `{ "ok": true }` for a valid email, so it cannot be used to find out who has an account.',
    ],
  },
  {
    key: 'POST /auth/verify',
    section: 'Login',
    who: 'anyone',
    summary: 'Exchanges the email and code for a login token.',
    notes: [
      'The code is valid for 5 minutes, works once, and allows 5 tries.',
      'The token lasts 12 hours. Send it as `Authorization: Bearer <token>` on every other call.',
      'Emails listed in `OPS_EMAILS` get the `ops` group (needed for the ops and dev endpoints).',
    ],
  },
  {
    key: 'GET /constants',
    section: 'Reference data',
    who: 'anyone',
    summary:
      'The fixed lists the app is built on: categories, interest tags, cities (with state), states, chat questions with their answers, stickers and the event cheers.',
    notes: [
      'Every chat message must use ids from these lists. There is only one event cheer, "Can\'t wait!".',
      'Answer ids look like `q-colour:red`.',
    ],
  },
  {
    key: 'GET /catalog',
    section: 'Reference data',
    who: 'any logged-in user',
    summary: 'All 60 products, for the wishlist picker.',
    notes: [
      '`imageUrl` is a path such as `/images/books-01.svg`. Put the API address in front of it: `http://localhost:4000/images/books-01.svg`.',
    ],
  },
  {
    key: 'POST /events',
    section: 'Events and invites',
    who: 'any logged-in user',
    summary: 'Creates an event. The creator becomes the organizer, with a random festive nickname.',
    notes: [
      '`budgetInr` is a whole number from 300 to 10000. `giftDay` is `YYYY-MM-DD` and must be in the future.',
      '`inviteUrl` is built from `WEB_ORIGIN`: `<WEB_ORIGIN>/?invite=<code>`.',
    ],
  },
  {
    key: 'GET /invites/:code',
    section: 'Events and invites',
    who: 'anyone',
    summary:
      'What the invite page may show: the event name, the budget and the gift day. Nothing else.',
    notes: ['The code is not case sensitive.'],
  },
  {
    key: 'POST /invites/:code/join',
    section: 'Events and invites',
    who: 'any logged-in user',
    summary: 'Joins the event as a member and gets a random nickname that is unique in the event.',
    notes: [
      'After the draw nobody can join (`409 ALREADY_DRAWN`).',
      "`memberId` is your own id; you never see anyone else's.",
    ],
  },
  {
    key: 'GET /me/events',
    section: 'Events and invites',
    who: 'any logged-in user',
    summary: 'The events I am in, with my role and my nickname.',
    notes: ['Events you have left are not listed.'],
  },
  {
    key: 'GET /events/:id',
    section: 'Events and invites',
    who: 'member',
    summary: 'Event name, budget, gift day, the single order-by date, status and member count.',
    notes: [
      '`orderBy` is `null` until the draw. It is one date for the whole event.',
      '`status` is `OPEN` (before the draw), `DRAWN`, or `DONE` (after gift day).',
      'Someone who is not a member, and an event that does not exist, both get `403 FORBIDDEN`.',
    ],
  },
  {
    key: 'PUT /events/:id/me/profile',
    section: 'Profile and wishlist',
    who: 'member',
    summary: 'Saves my real details and tastes. This also marks my profile as done.',
    notes: [
      '`likes` and `dislikes` are exactly 3 different categories each and must not overlap. `interestTags` is up to 10 tags from the list.',
      'A known `city` decides the `state`. For `"Other"` send a `state` from the states list.',
      'Phone numbers are tidied (`+91 98765-43210` becomes `9876543210`).',
      'After the draw the name, city, state and tastes are locked (`409 ALREADY_DRAWN`). Address, pincode and phone can still be changed (send just those fields, or a full profile) until a gift to you has shipped (`409 ORDER_LOCKED`). An order that is still PLACED or PACKED gets the new address too.',
    ],
  },
  {
    key: 'GET /events/:id/me/profile',
    section: 'Profile and wishlist',
    who: 'member',
    summary: 'My own profile, and my wishlist as product ids.',
    notes: [
      'Before the profile is saved the answer is `{ "profileDone": false, "wishlist": [] }`.',
    ],
  },
  {
    key: 'PUT /events/:id/me/wishlist',
    section: 'Profile and wishlist',
    who: 'member',
    summary: 'Replaces my wishlist: up to 10 different products from the catalog.',
    notes: ['Send `{ "productIds": [] }` to clear it.'],
  },
  {
    key: 'GET /events/:id/organizer/members',
    section: 'Organizer',
    who: 'organizer',
    summary: 'Everyone in the event, by real name, with profile status.',
    notes: [
      'No nicknames, cities or addresses. `realName` is `null` until that person has saved a profile.',
      '`memberId` is an opaque id used only to write rules. It is never shown to members and is not linked to a nickname.',
      'People who left stay in the list with `status: "LEFT"`.',
    ],
  },
  {
    key: 'GET /events/:id/organizer/stats',
    section: 'Organizer',
    who: 'organizer',
    summary:
      'Counts only: members joined, profiles done, and how many gifts are not ordered, placed, shipped and delivered.',
    notes: [
      '`placed` counts orders still PLACED or PACKED. Cancelled orders are never counted. `notOrdered` is 0 before the draw.',
    ],
  },
  {
    key: 'GET /events/:id/rules',
    section: 'Organizer',
    who: 'organizer',
    summary: 'The "must not be matched" rules, shown with real names.',
  },
  {
    key: 'POST /events/:id/rules',
    section: 'Organizer',
    who: 'organizer',
    summary:
      'Adds a rule: `fromMemberId` must not give to `toMemberId` (and the other way too if `twoWay` is true).',
    notes: [
      'Only before the draw. Both people must be active members, different, and the rule must not already exist.',
    ],
  },
  {
    key: 'DELETE /events/:id/rules/:ruleId',
    section: 'Organizer',
    who: 'organizer',
    summary: 'Removes a rule. This is also what the one-tap fixes from the draw check call.',
    notes: ['Only before the draw.'],
  },
  {
    key: 'POST /events/:id/draw/check',
    section: 'Organizer',
    who: 'organizer',
    summary:
      'Can the draw work with the current rules? If not: who is stuck, a plain message, and up to 3 rules whose removal would help.',
    notes: [
      '`fixes[].makesFeasible` is true when removing just that rule makes the draw possible; `touches` is how many stuck people it helps. Apply a fix with `DELETE .../rules/:ruleId`.',
      'This is for the organizer only, so it uses real names.',
    ],
  },
  {
    key: 'POST /events/:id/draw',
    section: 'Organizer',
    who: 'organizer',
    summary:
      'Puts everyone in one secret loop and sets the one order-by date. The answer says nothing about who gives to whom.',
    notes: [
      'Needs at least 3 members and every profile finished (`PROFILE_INCOMPLETE`, `TOO_FEW_MEMBERS`).',
      'If the rules make it impossible: `422 DRAW_IMPOSSIBLE`, with the same explanation and fixes as the draw check in `error.details`.',
      '`tight` is true when gift day is too close for the slowest delivery, so the order-by date was pushed to tomorrow.',
      'Every member gets a "your match is ready" notification.',
    ],
  },
  {
    key: 'POST /events/:id/draw/reset',
    section: 'Organizer',
    who: 'organizer (local development only)',
    summary:
      'Safety net: removes every assignment and sets the event back to `OPEN`, so a draw that failed halfway can be run again.',
    notes: [
      'Only exists when `APP_ENV=local` (otherwise the route is not there at all: 404). Refused with `ORDER_LOCKED` once any gift has been ordered.',
    ],
  },
  {
    key: 'GET /events/:id/me/match',
    section: 'My match and gifts',
    who: 'member',
    summary:
      'Who I am gifting: their nickname and tastes, the budget and the order-by date, and my own order if I placed one.',
    notes: [
      "The receiver's real name, city, address, phone and ids are never included.",
      '`409 NOT_DRAWN` before the draw.',
    ],
  },
  {
    key: 'GET /events/:id/me/catalog',
    section: 'My match and gifts',
    who: 'member',
    summary:
      'The products I may choose for my receiver: categories they like, none they dislike, within the budget, best first.',
    notes: [
      'Costing at least 40% of the budget, unless fewer than 5 products qualify (then only that floor is dropped). The budget limit and disliked categories are never relaxed.',
    ],
  },
  {
    key: 'GET /events/:id/me/suggestions',
    section: 'My match and gifts',
    who: 'member',
    summary: 'Three to five gift ideas, each with a short "why".',
  },
  {
    key: 'POST /events/:id/me/order',
    section: 'My match and gifts',
    who: 'member',
    summary:
      'Places the order for my receiver. The platform ships it to their hidden address, labelled "From: Secret Santa, Sorted".',
    notes: [
      'The backend refuses disliked or not-liked categories (`PRODUCT_NOT_ALLOWED`), anything over the budget (`OVER_BUDGET`) and a second order (`ALREADY_ORDERED`), whatever the UI shows.',
      'The receiver is not told anything at this point (see `GET /events/:id/me/incoming`).',
    ],
  },
  {
    key: 'GET /events/:id/me/incoming',
    section: 'My match and gifts',
    who: 'member',
    summary:
      'The gift coming to me: `NONE`, `ON_ITS_WAY` or `DELIVERED`. The product is only included once it is `DELIVERED`.',
    notes: [
      'It stays `NONE` while the order is only PLACED: nothing a receiver sees may happen at the moment their Santa clicks "order". It becomes `ON_ITS_WAY` when the gift is packed (by the fulfilment simulator or ops).',
      '`date` is the day of the latest step in India time (`YYYY-MM-DD`). There is never a time of day, and nothing about the giver.',
      '`myReaction` appears once I have reacted to the delivered gift (see the next endpoint).',
    ],
  },
  {
    key: 'POST /events/:id/me/incoming/reaction',
    section: 'My match and gifts',
    who: 'member',
    summary:
      'Unboxing reaction: once my gift is `DELIVERED`, I tap one of the fixed reactions (`GET /constants` → `reactions`). My Santa is notified and sees it on `GET /events/:id/me/match` as `myOrder.reaction`.',
    notes: [
      'Body is exactly `{ reactionId }`. Anything else is `VALIDATION_ERROR`; there is no free text.',
      'Once per gift (`ALREADY_REACTED`), and only after delivery (`NOT_DELIVERED`).',
      'Returns my incoming-gift view with `myReaction`. Nothing about the Santa, and the Santa sees no date for the reaction.',
    ],
  },
  {
    key: 'POST /events/:id/me/leave',
    section: 'My match and gifts',
    who: 'member',
    summary:
      'Leaves the event. After the draw the loop is repaired so usually only one giver gets a new person.',
    notes: [
      'The organizer cannot leave (`403`).',
      'Once a gift **to you** has shipped (or been delivered) you cannot leave: `409 ORDER_LOCKED` ("A gift is already on its way to you, so you can\'t leave now.") and nothing changes. A gift you sent yourself that has shipped does not stop you: your receiver keeps it.',
      'If fewer than 3 people would be left after the draw: `409 REPAIR_REQUIRES_REDRAW` and nothing changes.',
      'Repair keeps one loop (direct, or a three-way splice), never a pair giving to each other. Unshipped orders of re-pointed givers are cancelled; shipped ones are never touched. If the leaver\'s gift had already shipped, the receiver keeps it and the leaver\'s Santa is freed ("Your match left the event, no gift needed from you.").',
    ],
  },
  {
    key: 'POST /events/:id/me/guess',
    section: 'Guess your Santa',
    who: 'member',
    summary:
      'Once my gift is `DELIVERED`, I type the real name of the person I think is my Santa, from what I know about them. No list of names is ever shown. One guess, before the reveal.',
    notes: [
      'Body is exactly `{ name }`: 2 to 80 characters: letters, digits, spaces, dots, apostrophes or hyphens. Case, accents, punctuation and extra spaces are ignored.',
      'Right if it is the full real name, or the first name alone when nobody else in the event shares that first name.',
      'The typed name is not stored, only right/wrong, and the reply is the same either way: nobody learns the result until the reveal.',
      'Once per gift (`ALREADY_GUESSED`), only after delivery (`NOT_DELIVERED`), and not after the reveal (`ALREADY_REVEALED`).',
    ],
  },
  {
    key: 'GET /events/:id/reveal',
    section: 'Guess your Santa',
    who: 'member',
    summary:
      'The game state. Before the reveal: `{ revealed: false, canGuess, guessed }`. After it: my Santa by nickname, whether I guessed right, whether my receiver guessed me, and the leaderboard.',
    notes: [
      'Real names never appear: everyone is shown by event nickname, and there are no dates.',
      '`guessedRight` and `myReceiverGuessedMe` are `null` when there was no guess.',
      '`leaderboard.detectives` lists the people who guessed right, first to guess first.',
    ],
  },
  {
    key: 'POST /events/:id/reveal',
    section: 'Guess your Santa',
    who: 'organizer',
    summary:
      'Reveal day: closes guessing and shows every member who their Santa was. Every active member gets a `SANTA_REVEALED` notification. Returns the organizer’s own reveal view.',
    notes: [
      'Only after the draw (`NOT_DRAWN`), and once (`ALREADY_REVEALED`). Not every gift has to be delivered first.',
    ],
  },
  {
    key: 'GET /events/:id/threads/:thread/messages',
    section: 'Chat',
    who: 'member',
    summary:
      'Messages in one chat, oldest first. `:thread` is `to-my-receiver` (I am the Santa), `to-my-santa` (I am the receiver) or `event` (everyone).',
    notes: [
      "Private messages carry `fromRole` (`SANTA` or `RECEIVER`), never anyone's id or nickname. Event messages carry the sender's nickname in `fromRole`.",
      '`date` is the day only (India time), never a time of day; use the order of the list for the sequence.',
      'Private chats open after the draw. A chat with someone who left is gone (`404`).',
    ],
  },
  {
    key: 'POST /events/:id/threads/:thread/messages',
    section: 'Chat',
    who: 'member',
    summary:
      'Sends a message. There is no free text: send exactly one of `{ questionId }`, `{ questionId, answerId }` or `{ stickerId }`, using ids from `GET /constants`.',
    notes: [
      'A Santa (`to-my-receiver`) can ask questions and send stickers. A receiver (`to-my-santa`) can answer questions that were asked in that chat, and send stickers. The event chat takes stickers and the "Can\'t wait!" cheer.',
      'Anything else is `400 INVALID_MESSAGE`.',
    ],
  },
  {
    key: 'GET /me/notifications',
    section: 'Notifications',
    who: 'any logged-in user',
    summary: 'My notifications across all my events, newest first (at most 100).',
    notes: [
      '`date` is the day only (India time). The text is festive and never contains names, cities or products.',
    ],
  },
  {
    key: 'POST /me/notifications/read',
    section: 'Notifications',
    who: 'any logged-in user',
    summary: 'Marks all my notifications as read.',
  },
  {
    key: 'GET /ops/orders',
    section: 'Fulfilment (ops)',
    who: 'ops',
    summary: 'Every active order with where to ship and what. No giver information, no event.',
    notes: ['Cancelled orders are not listed. The addresses are returned here and nowhere else.'],
  },
  {
    key: 'POST /ops/orders/:orderId/status',
    section: 'Fulfilment (ops)',
    who: 'ops',
    summary:
      'Moves an order one step forward: PLACED, PACKED, SHIPPED, DELIVERED. The giver and the receiver are notified.',
    notes: [
      'The body is optional. If you send `{ "status": "SHIPPED" }` it must be the next step, or you get `400`.',
      'The receiver hears "on its way" when the order is PACKED.',
    ],
  },
  {
    key: 'POST /dev/jobs/reminders/run',
    section: 'Dev helpers (local only)',
    who: 'ops (local development only)',
    summary:
      'Runs the reminders job right now. With `?force=true` it ignores the once-a-day rule, for demos.',
    notes: [
      'Only exists when `APP_ENV=local`. Reminders: profile nudges before the draw, order nudges after it, and a countdown in the last 7 days.',
    ],
  },
  {
    key: 'POST /dev/jobs/fulfilment/run',
    section: 'Dev helpers (local only)',
    who: 'ops (local development only)',
    summary:
      'Runs the fulfilment simulator once, right now. Each order moves one step if it has waited long enough (30 seconds in demo mode).',
    notes: ['Only exists when `APP_ENV=local`.'],
  },
];

const SECTION_ORDER = [
  'Login',
  'Reference data',
  'Events and invites',
  'Profile and wishlist',
  'Organizer',
  'My match and gifts',
  'Guess your Santa',
  'Chat',
  'Notifications',
  'Fulfilment (ops)',
  'Dev helpers (local only)',
];

const ERROR_MEANING: Record<ErrorCode, string> = {
  UNAUTHORIZED: 'No token, a bad or expired token, or a wrong or expired login code.',
  FORBIDDEN:
    'Logged in, but not allowed: not a member of that event, not the organizer, or not ops.',
  NOT_FOUND: 'That thing does not exist (for example an unknown rule, order or chat).',
  VALIDATION_ERROR:
    'The input is not valid. `error.details.fields` names each field that needs attention.',
  INVALID_INVITE: 'The invite code is not valid.',
  ALREADY_MEMBER: 'You are already in this event.',
  PROFILE_INCOMPLETE:
    'Everyone needs a finished profile first (the draw), or your match has not finished theirs.',
  DRAW_IMPOSSIBLE:
    'The rules make a draw impossible. `error.details` explains who is stuck and offers fixes.',
  ALREADY_DRAWN:
    'The draw has already happened (so no joining, rule changes or locked profile fields).',
  NOT_DRAWN: 'The draw has not happened yet.',
  TOO_FEW_MEMBERS: 'A draw needs at least 3 people.',
  PRODUCT_NOT_ALLOWED:
    'That product is not allowed for your receiver (disliked, not liked, unknown, or below the price floor).',
  OVER_BUDGET: 'That product costs more than the budget.',
  ALREADY_ORDERED: 'You already have an active order.',
  ORDER_LOCKED:
    'The order has gone too far to change (shipped, delivered, or already at its last step).',
  INVALID_MESSAGE:
    'A chat message must be a question, an answer or a sticker from the fixed lists, and allowed for that chat.',
  REPAIR_REQUIRES_REDRAW:
    'Leaving now would leave fewer than 3 people, so the exchange cannot be repaired automatically.',
  RATE_LIMITED: 'Too many login-code requests: wait for `Retry-After` seconds.',
  INTERNAL_ERROR: 'Something went wrong on the server.',
  NOT_DELIVERED:
    'Your gift has not been delivered yet, so you cannot react to it or guess your Santa.',
  ALREADY_REACTED: 'You have already reacted to this gift (one reaction per gift).',
  ALREADY_GUESSED: 'You have already guessed your Santa (one guess per gift).',
  ALREADY_REVEALED:
    'The Santas have already been revealed: guessing is closed and it happens once.',
};

/* -------------------------------- recording the story -------------------------------- */

interface Example {
  title: string;
  who: string;
  method: string;
  path: string;
  requestBody?: unknown;
  hasToken: boolean;
  status: number;
  responseBody: unknown;
}

/** Long lists are cut to two items so the examples stay readable. */
function shorten(value: unknown): unknown {
  if (Array.isArray(value)) {
    const items = value.slice(0, value.length > 3 ? 2 : 3).map(shorten);
    return value.length > 3 ? [...items, `... ${value.length - 2} more`] : items;
  }
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value).map(([k, v]) => [k, k === 'token' ? '<token>' : shorten(v)]),
    );
  }
  return value;
}

function maskLoginCode(body: unknown): unknown {
  const b = body as { email?: unknown; code?: unknown } | undefined;
  if (b && typeof b.code === 'string' && /^\d{6}$/.test(b.code) && b.code !== '000000') {
    return { ...b, code: '123456' };
  }
  return body;
}

const STATUS_TEXT: Record<number, string> = {
  200: 'OK',
  201: 'Created',
  204: 'No Content',
  400: 'Bad Request',
  401: 'Unauthorized',
  403: 'Forbidden',
  404: 'Not Found',
  409: 'Conflict',
  422: 'Unprocessable Entity',
  429: 'Too Many Requests',
  500: 'Internal Server Error',
};

async function playStory(): Promise<Map<string, Example[]>> {
  const examples = new Map<string, Example[]>();
  const stack = await startStack({
    apiPort: PORT,
    name: 'DOCS',
    seed: 424242,
    startAt: new Date('2026-12-10T06:00:00.000Z'),
    webOrigin: 'http://localhost:5173',
  });
  try {
    const send = async (
      token: string | undefined,
      method: string,
      path: string,
      body?: unknown,
    ) => {
      const res = await fetch(stack.apiUrl + path, {
        method,
        headers: {
          ...(token ? { authorization: `Bearer ${token}` } : {}),
          ...(body !== undefined ? { 'content-type': 'application/json' } : {}),
        },
        ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
      });
      const text = await res.text();
      let parsed: any = text;
      try {
        parsed = text ? JSON.parse(text) : null;
      } catch {
        /* not JSON */
      }
      return { status: res.status, body: parsed as any };
    };

    interface Actor {
      label: string;
      email: string;
      token?: string;
    }
    const actors = new Map<string, Actor>();
    const person = (label: string, email: string): Actor => {
      const a = { label, email };
      actors.set(email, a);
      return a;
    };
    /** A call that is also recorded as an example under `key`. */
    const show = async (
      key: string,
      title: string,
      who: Actor | null,
      method: string,
      path: string,
      body?: unknown,
    ) => {
      const res = await send(who?.token, method, path, body);
      const list = examples.get(key) ?? [];
      list.push({
        title,
        who: who ? who.label : 'no login',
        method,
        path,
        // The real code is random each run; the docs show a placeholder (the wrong-code example keeps 000000).
        requestBody: maskLoginCode(body),
        hasToken: !!who?.token,
        status: res.status,
        responseBody: shorten(res.body),
      });
      examples.set(key, list);
      return res;
    };
    const quiet = (who: Actor | null, method: string, path: string, body?: unknown) =>
      send(who?.token, method, path, body);

    const login = async (a: Actor) => {
      await quiet(null, 'POST', '/auth/start', { email: a.email });
      const res = await quiet(null, 'POST', '/auth/verify', {
        email: a.email,
        code: stack.lastCode(a.email),
      });
      a.token = res.body.token;
    };

    /* ---- login ---- */
    type F = (typeof DEMO_FRIENDS)[number];
    const [rF, kF, mF, aF] = DEMO_FRIENDS.slice(0, 4) as [F, F, F, F];
    const riya = person('Riya (the organizer)', 'riya@example.com');
    const kabir = person('Kabir', 'kabir@example.com');
    const meera = person('Meera', 'meera@example.com');
    const arjun = person('Arjun', 'arjun@example.com');
    const outsider = person('Someone outside the event', 'outsider@example.com');
    const ops = person('The ops user', 'ops@local.test');

    await show('POST /auth/start', 'Ask for a login code', null, 'POST', '/auth/start', {
      email: riya.email,
    });
    await show('POST /auth/start', 'Asking again too soon', null, 'POST', '/auth/start', {
      email: riya.email,
    });
    await show('POST /auth/start', 'Not an email address', null, 'POST', '/auth/start', {
      email: 'nope',
    });
    const verified = await show(
      'POST /auth/verify',
      'Log in with the code',
      null,
      'POST',
      '/auth/verify',
      {
        email: riya.email,
        code: stack.lastCode(riya.email),
      },
    );
    riya.token = verified.body.token;
    await show('POST /auth/verify', 'A wrong code', null, 'POST', '/auth/verify', {
      email: riya.email,
      code: '000000',
    });
    for (const a of [kabir, meera, arjun, outsider, ops]) await login(a);

    await show('GET /constants', 'Fixed lists (shortened here)', null, 'GET', '/constants');
    await show('GET /catalog', 'The catalog (shortened here)', riya, 'GET', '/catalog');

    /* ---- event, invite, join ---- */
    await show('POST /events', 'A budget below the minimum', riya, 'POST', '/events', {
      name: 'Friends Santa',
      budgetInr: 250,
      giftDay: '2026-12-25',
    });
    const created = await show('POST /events', 'Create an event', riya, 'POST', '/events', {
      name: 'Friends Santa',
      budgetInr: 1000,
      giftDay: '2026-12-25',
    });
    const eventId: string = created.body.eventId;
    const code: string = created.body.inviteCode;
    await show('GET /invites/:code', 'The invite page', null, 'GET', `/invites/${code}`);
    await show(
      'GET /invites/:code',
      'A code that does not exist',
      null,
      'GET',
      '/invites/NOSUCHCD',
    );
    const joinedKabir = await show(
      'POST /invites/:code/join',
      'Join with the invite code',
      kabir,
      'POST',
      `/invites/${code}/join`,
    );
    await show('POST /invites/:code/join', 'Joining twice', kabir, 'POST', `/invites/${code}/join`);
    const joinedMeera = await quiet(meera, 'POST', `/invites/${code}/join`);
    const joinedArjun = await quiet(arjun, 'POST', `/invites/${code}/join`);
    await show('GET /me/events', 'My events', riya, 'GET', '/me/events');
    await show('GET /events/:id', 'The event', riya, 'GET', `/events/${eventId}`);
    await show(
      'GET /events/:id',
      'Someone who is not a member',
      outsider,
      'GET',
      `/events/${eventId}`,
    );

    /* ---- profiles ---- */
    const profileOf = (f: typeof rF) => ({
      realName: f.name,
      city: f.city,
      address: f.address,
      pincode: f.pincode,
      phone: f.phone,
      likes: f.likes,
      dislikes: f.dislikes,
      interestTags: f.tags,
    });
    await show(
      'GET /events/:id/me/profile',
      'Before saving a profile',
      riya,
      'GET',
      `/events/${eventId}/me/profile`,
    );
    await show(
      'PUT /events/:id/me/profile',
      'A pincode that is not valid',
      riya,
      'PUT',
      `/events/${eventId}/me/profile`,
      { ...profileOf(rF), pincode: '12' },
    );
    await show(
      'PUT /events/:id/me/profile',
      'Save my profile',
      riya,
      'PUT',
      `/events/${eventId}/me/profile`,
      profileOf(rF),
    );
    await quiet(kabir, 'PUT', `/events/${eventId}/me/profile`, profileOf(kF));
    await quiet(meera, 'PUT', `/events/${eventId}/me/profile`, profileOf(mF));
    await quiet(arjun, 'PUT', `/events/${eventId}/me/profile`, profileOf(aF));
    await show(
      'PUT /events/:id/me/wishlist',
      'Save a wishlist',
      kabir,
      'PUT',
      `/events/${eventId}/me/wishlist`,
      { productIds: ['tech-02', 'music-02'] },
    );
    await show(
      'GET /events/:id/me/profile',
      'My profile with the wishlist',
      kabir,
      'GET',
      `/events/${eventId}/me/profile`,
    );

    /* ---- organizer ---- */
    const members = await show(
      'GET /events/:id/organizer/members',
      'Who is in',
      riya,
      'GET',
      `/events/${eventId}/organizer/members`,
    );
    await show(
      'GET /events/:id/organizer/stats',
      'Counts before the draw',
      riya,
      'GET',
      `/events/${eventId}/organizer/stats`,
    );
    const idByName = new Map<string, string>(
      members.body.members.map((m: any) => [m.realName, m.memberId]),
    );
    const idOf = (f: typeof rF) => idByName.get(f.name)!;

    // an impossible draw first: Kabir, Meera and Arjun may not give to each other
    const stuck = [
      [kF, mF],
      [kF, aF],
      [mF, kF],
      [mF, aF],
      [aF, kF],
      [aF, mF],
    ] as const;
    const stuckRules: string[] = [];
    for (const [from, to] of stuck) {
      const r = await quiet(riya, 'POST', `/events/${eventId}/rules`, {
        fromMemberId: idOf(from),
        toMemberId: idOf(to),
      });
      stuckRules.push(r.body.ruleId);
    }
    await show(
      'POST /events/:id/draw/check',
      'A draw that cannot work',
      riya,
      'POST',
      `/events/${eventId}/draw/check`,
    );
    await show(
      'POST /events/:id/draw',
      'Trying to draw with those rules',
      riya,
      'POST',
      `/events/${eventId}/draw`,
    );
    await show(
      'DELETE /events/:id/rules/:ruleId',
      'Remove a rule',
      riya,
      'DELETE',
      `/events/${eventId}/rules/${stuckRules[0]}`,
    );
    for (const id of stuckRules.slice(1))
      await quiet(riya, 'DELETE', `/events/${eventId}/rules/${id}`);
    await show(
      'POST /events/:id/rules',
      'Riya and Kabir must not be matched',
      riya,
      'POST',
      `/events/${eventId}/rules`,
      { fromMemberId: idOf(rF), toMemberId: idOf(kF), twoWay: true },
    );
    await show(
      'POST /events/:id/rules',
      'The same rule again',
      riya,
      'POST',
      `/events/${eventId}/rules`,
      { fromMemberId: idOf(rF), toMemberId: idOf(kF), twoWay: true },
    );
    await show(
      'GET /events/:id/rules',
      'The rules, with real names',
      riya,
      'GET',
      `/events/${eventId}/rules`,
    );
    await show(
      'POST /events/:id/draw/check',
      'A draw that works',
      riya,
      'POST',
      `/events/${eventId}/draw/check`,
    );
    await show(
      'POST /events/:id/draw',
      'Someone who is not the organizer',
      kabir,
      'POST',
      `/events/${eventId}/draw`,
    );
    await show('POST /events/:id/draw', 'Draw', riya, 'POST', `/events/${eventId}/draw`);
    await show('POST /events/:id/draw', 'Drawing again', riya, 'POST', `/events/${eventId}/draw`);
    await show(
      'POST /events/:id/draw/reset',
      'Undo the draw (local development only)',
      riya,
      'POST',
      `/events/${eventId}/draw/reset`,
    );
    await quiet(riya, 'POST', `/events/${eventId}/draw`);

    /* ---- matches ---- */
    const friends = [
      { actor: riya, joined: { body: { nickname: '' } } as any },
      { actor: kabir, joined: joinedKabir },
      { actor: meera, joined: joinedMeera },
      { actor: arjun, joined: joinedArjun },
    ];
    const byNickname = new Map<string, Actor>();
    for (const f of friends) {
      const mine =
        f.actor === riya
          ? (await quiet(riya, 'GET', '/me/events')).body.events[0].nickname
          : f.joined.body.nickname;
      byNickname.set(mine, f.actor);
    }
    const match = await show(
      'GET /events/:id/me/match',
      'My match',
      riya,
      'GET',
      `/events/${eventId}/me/match`,
    );
    const riyasReceiver = byNickname.get(match.body.receiver.nickname)!;
    await show(
      'GET /events/:id/me/match',
      'Before the draw has happened (a different event)',
      riya,
      'GET',
      `/events/${(await quiet(riya, 'POST', '/events', { name: 'Not drawn yet', budgetInr: 500, giftDay: '2026-12-31' })).body.eventId}/me/match`,
    );
    const cat = await show(
      'GET /events/:id/me/catalog',
      'Gifts I may choose (shortened here)',
      riya,
      'GET',
      `/events/${eventId}/me/catalog`,
    );
    await show(
      'GET /events/:id/me/suggestions',
      'Gift ideas',
      riya,
      'GET',
      `/events/${eventId}/me/suggestions`,
    );

    const catalog = (await quiet(riya, 'GET', '/catalog')).body.products as any[];
    const disliked = catalog.find((p) => match.body.receiver.dislikes.includes(p.category));
    const pricey = catalog.find(
      (p) => match.body.receiver.likes.includes(p.category) && p.priceInr > 1000,
    );
    await show(
      'POST /events/:id/me/order',
      'A product the receiver dislikes',
      riya,
      'POST',
      `/events/${eventId}/me/order`,
      { productId: disliked.productId },
    );
    await show(
      'POST /events/:id/me/order',
      'A product over the budget',
      riya,
      'POST',
      `/events/${eventId}/me/order`,
      { productId: pricey.productId },
    );
    const firstProduct = (await quiet(riya, 'GET', `/events/${eventId}/me/catalog`)).body
      .products[0].productId;
    const ordered = await show(
      'POST /events/:id/me/order',
      'Place the order',
      riya,
      'POST',
      `/events/${eventId}/me/order`,
      { productId: firstProduct },
    );
    await show(
      'POST /events/:id/me/order',
      'A second order',
      riya,
      'POST',
      `/events/${eventId}/me/order`,
      { productId: firstProduct },
    );
    for (const a of [kabir, meera, arjun]) {
      const c = await quiet(a, 'GET', `/events/${eventId}/me/catalog`);
      await quiet(a, 'POST', `/events/${eventId}/me/order`, {
        productId: c.body.products[0].productId,
      });
    }
    await show(
      'GET /events/:id/me/match',
      'My match, after I ordered',
      riya,
      'GET',
      `/events/${eventId}/me/match`,
    );
    await show(
      'GET /events/:id/me/incoming',
      'The receiver: nothing visible yet (the order is only placed)',
      riyasReceiver,
      'GET',
      `/events/${eventId}/me/incoming`,
    );

    /* ---- chat ---- */
    const base = `/events/${eventId}/threads`;
    await show(
      'POST /events/:id/threads/:thread/messages',
      'A Santa asks a question',
      riya,
      'POST',
      `${base}/to-my-receiver/messages`,
      { questionId: 'q-colour' },
    );
    await show(
      'GET /events/:id/threads/:thread/messages',
      'The receiver reads it (no names, no ids)',
      riyasReceiver,
      'GET',
      `${base}/to-my-santa/messages`,
    );
    await show(
      'POST /events/:id/threads/:thread/messages',
      'The receiver answers',
      riyasReceiver,
      'POST',
      `${base}/to-my-santa/messages`,
      { questionId: 'q-colour', answerId: 'q-colour:blue' },
    );
    await show(
      'POST /events/:id/threads/:thread/messages',
      'A sticker',
      riyasReceiver,
      'POST',
      `${base}/to-my-santa/messages`,
      { stickerId: 'thank-you-santa' },
    );
    await show(
      'POST /events/:id/threads/:thread/messages',
      'The event chat',
      kabir,
      'POST',
      `${base}/event/messages`,
      { stickerId: 'cheer-cant-wait' },
    );
    await show(
      'POST /events/:id/threads/:thread/messages',
      'Free text is refused',
      riya,
      'POST',
      `${base}/to-my-receiver/messages`,
      { text: 'hello' },
    );
    await show(
      'GET /events/:id/threads/:thread/messages',
      "The Santa's side of the chat",
      riya,
      'GET',
      `${base}/to-my-receiver/messages`,
    );
    await show(
      'GET /events/:id/threads/:thread/messages',
      'The event chat',
      riya,
      'GET',
      `${base}/event/messages`,
    );

    /* ---- fulfilment ---- */
    const opsList = await show(
      'GET /ops/orders',
      'Orders to ship (shortened here)',
      ops,
      'GET',
      '/ops/orders',
    );
    void opsList;
    await show('GET /ops/orders', 'A regular user', riya, 'GET', '/ops/orders');
    await show(
      'POST /ops/orders/:orderId/status',
      'Pack the order',
      ops,
      'POST',
      `/ops/orders/${ordered.body.orderId}/status`,
      {},
    );
    await show(
      'GET /events/:id/me/incoming',
      'The receiver once it is packed',
      riyasReceiver,
      'GET',
      `/events/${eventId}/me/incoming`,
    );
    await show(
      'GET /me/notifications',
      "The receiver's notifications (shortened here)",
      riyasReceiver,
      'GET',
      '/me/notifications',
    );
    await show(
      'POST /me/notifications/read',
      'Mark them all read',
      riyasReceiver,
      'POST',
      '/me/notifications/read',
    );
    await show(
      'POST /ops/orders/:orderId/status',
      'Skipping a step',
      ops,
      'POST',
      `/ops/orders/${ordered.body.orderId}/status`,
      { status: 'DELIVERED' },
    );
    await quiet(ops, 'POST', `/ops/orders/${ordered.body.orderId}/status`, {});
    await quiet(ops, 'POST', `/ops/orders/${ordered.body.orderId}/status`, {});
    await show(
      'GET /events/:id/me/incoming',
      'The receiver once it is delivered',
      riyasReceiver,
      'GET',
      `/events/${eventId}/me/incoming`,
    );
    await show(
      'POST /events/:id/me/incoming/reaction',
      'The receiver reacts to the unboxed gift',
      riyasReceiver,
      'POST',
      `/events/${eventId}/me/incoming/reaction`,
      { reactionId: 'loved-it' },
    );
    await show(
      'POST /events/:id/me/incoming/reaction',
      'A second reaction is refused',
      riyasReceiver,
      'POST',
      `/events/${eventId}/me/incoming/reaction`,
      { reactionId: 'big-hug' },
    );
    await show(
      'GET /events/:id/me/match',
      'The Santa sees the reaction on their order',
      riya,
      'GET',
      `/events/${eventId}/me/match`,
    );

    /* ---- guess your Santa ---- */
    await show(
      'GET /events/:id/reveal',
      'Before the reveal: I may guess',
      riyasReceiver,
      'GET',
      `/events/${eventId}/reveal`,
    );
    await show(
      'POST /events/:id/me/guess',
      'The receiver types who they think their Santa is',
      riyasReceiver,
      'POST',
      `/events/${eventId}/me/guess`,
      { name: rF.name },
    );
    await show(
      'POST /events/:id/me/guess',
      'A second guess is refused',
      riyasReceiver,
      'POST',
      `/events/${eventId}/me/guess`,
      { name: 'Someone Else' },
    );
    await show(
      'POST /events/:id/reveal',
      'The organizer reveals the Santas',
      riya,
      'POST',
      `/events/${eventId}/reveal`,
    );
    await show(
      'GET /events/:id/reveal',
      'After the reveal: my Santa, my result and the leaderboard',
      riyasReceiver,
      'GET',
      `/events/${eventId}/reveal`,
    );
    await show(
      'POST /events/:id/reveal',
      'Revealing twice is refused',
      riya,
      'POST',
      `/events/${eventId}/reveal`,
    );
    await show(
      'POST /dev/jobs/reminders/run',
      'Run the reminders now, ignoring "once a day"',
      ops,
      'POST',
      '/dev/jobs/reminders/run?force=true',
    );
    stack.advanceClock(31_000);
    await show(
      'POST /dev/jobs/fulfilment/run',
      'Run the simulator now',
      ops,
      'POST',
      '/dev/jobs/fulfilment/run',
    );
    await show(
      'GET /events/:id/organizer/stats',
      'Counts after some deliveries',
      riya,
      'GET',
      `/events/${eventId}/organizer/stats`,
    );

    /* ---- leaving ---- */
    await show(
      'POST /events/:id/me/leave',
      'The organizer cannot leave',
      riya,
      'POST',
      `/events/${eventId}/me/leave`,
    );
    // Riya's order for her receiver has been delivered, so her receiver cannot leave any more.
    await show(
      'POST /events/:id/me/leave',
      'A gift to me has already shipped',
      riyasReceiver,
      'POST',
      `/events/${eventId}/me/leave`,
    );
    const leaver = [arjun, meera, kabir].find((a) => a !== riyasReceiver)!;
    await show(
      'POST /events/:id/me/leave',
      'Leaving when the exchange cannot be repaired automatically',
      leaver,
      'POST',
      `/events/${eventId}/me/leave`,
    );

    // A clean second event of five, where a leave is repaired: this is the normal case.
    const second = await quiet(riya, 'POST', '/events', {
      name: 'A second event',
      budgetInr: 800,
      giftDay: '2026-12-28',
    });
    const secondId: string = second.body.eventId;
    const five = [
      [riya, rF],
      [kabir, kF],
      [meera, mF],
      [arjun, aF],
      [outsider, DEMO_FRIENDS[4]!],
    ] as const;
    for (const [actor, friend] of five) {
      if (actor !== riya) await quiet(actor, 'POST', `/invites/${second.body.inviteCode}/join`);
      await quiet(actor, 'PUT', `/events/${secondId}/me/profile`, profileOf(friend));
    }
    await quiet(riya, 'POST', `/events/${secondId}/draw`);
    await show(
      'POST /events/:id/me/leave',
      'A member leaves after the draw (nothing had shipped, so the loop is repaired)',
      arjun,
      'POST',
      `/events/${secondId}/me/leave`,
    );
    await show(
      'GET /events/:id/organizer/members',
      'Afterwards, the organizer sees who left (by real name)',
      riya,
      'GET',
      `/events/${secondId}/organizer/members`,
    );
    void cat;
    return examples;
  } finally {
    await stack.stop();
  }
}

/* ------------------------------------ the document ------------------------------------ */

const json = (v: unknown) => JSON.stringify(v, null, 2);

function renderExample(e: Example): string {
  const [pathname] = e.path.split('?');
  const request = [
    `${e.method} ${e.path} HTTP/1.1`,
    ...(e.hasToken ? ['Authorization: Bearer <token>'] : []),
    ...(e.requestBody !== undefined
      ? ['Content-Type: application/json', '', json(e.requestBody)]
      : []),
  ].join('\n');
  void pathname;
  return [
    `**${e.title}** (as ${e.who})`,
    '',
    '```http',
    request,
    '```',
    '',
    `Response \`${e.status} ${STATUS_TEXT[e.status] ?? ''}\`:`,
    '',
    '```json',
    e.responseBody === null ? '(empty)' : json(e.responseBody),
    '```',
  ].join('\n');
}

export async function generateApiDocs(): Promise<string> {
  const examples = await playStory();

  const documented = new Set(ENDPOINTS.map((e) => e.key));
  for (const key of examples.keys()) {
    if (!documented.has(key))
      throw new Error(`The story recorded "${key}", which has no entry in ENDPOINTS.`);
  }
  for (const e of ENDPOINTS) {
    if (!examples.has(e.key))
      throw new Error(`"${e.key}" is documented but the story never calls it.`);
  }

  const out: string[] = [];
  out.push(
    '# Secret Santa, Sorted: API reference',
    '',
    '> Generated by `npm run docs:api` from real requests and responses. Do not edit by hand: change the',
    '> code or `scripts/gen-api-docs.ts` and run it again. A test fails if this file is out of date.',
    '',
    'For the frontend developer. Base URL locally: `http://localhost:4000`. Everything is JSON.',
    '',
    '## Using the API',
    '',
    '- **Client.** `apps/test-ui/src/api.ts` is a ready-made typed client for every endpoint below (it never throws; it returns `{ status, ok, body }`). Copy or import it. The response types are in `packages/shared/src/types.ts`.',
    '- **Login.** `POST /auth/start`, then `POST /auth/verify`, then send `Authorization: Bearer <token>` on every other call. Tokens last 12 hours.',
    '- **Errors** always look like `{ "error": { "code": "...", "message": "...", "details": ... } }`. Show `message` to people; branch on `code`.',
    "- **Dates and times.** Anything a person sees carries a **date only** (`YYYY-MM-DD`, India time), never a time of day: notifications, chat messages and the incoming gift. This is a privacy rule (exact times could be matched to a Santa's actions). The only exception is the ops screen, which shows `createdAt`.",
    '- **Images.** Product `imageUrl` values are paths like `/images/books-01.svg`. Put the API address in front: `http://localhost:4000/images/books-01.svg`.',
    '- **CORS.** The API allows the origin in `WEB_ORIGIN` (default `http://localhost:5173`).',
    '- **Lists in examples are shortened** to two items followed by `"... N more"`. Real responses are complete.',
    '- **Ids.** Event, member, order and message ids are UUIDs. The examples are real (the generator uses a fixed seed).',
    '',
    '### Who sees what',
    '',
    '| Role | Sees | Never sees |',
    '| --- | --- | --- |',
    "| Member (as Santa) | My receiver's **nickname** and tastes, the budget, the order-by date, my own order | Their name, city, address, phone, ids |",
    '| Member (as receiver) | Whether a gift is on its way (a day, not a time), and the product once delivered | Anything about their Santa: id, nickname, name, order time |',
    '| Organizer | Real names and profile status, the rules, counts | Nicknames, cities, addresses, who gives to whom, orders per person |',
    '| Ops | Where to ship and what | Who is giving, which event |',
    '',
    '### Error codes',
    '',
    '| HTTP | `error.code` | Meaning |',
    '| --- | --- | --- |',
    ...ERROR_CODES.map((c) => `| ${ERROR_HTTP_STATUS[c]} | \`${c}\` | ${ERROR_MEANING[c]} |`),
    '',
    '### A typical flow',
    '',
    '1. Log in: `POST /auth/start`, `POST /auth/verify`. Fixed lists: `GET /constants`.',
    '2. The organizer creates the event (`POST /events`) and shares the invite link; friends open `GET /invites/:code` and `POST /invites/:code/join`.',
    '3. Everyone saves a profile (`PUT .../me/profile`) and optionally a wishlist.',
    '4. The organizer adds rules, runs `POST .../draw/check`, applies any fixes (`DELETE .../rules/:ruleId`), then `POST .../draw`.',
    '5. Each Santa reads `GET .../me/match`, picks a gift (`.../me/catalog`, `.../me/suggestions`) and places the order (`POST .../me/order`).',
    '6. The platform ships it (ops screen or the simulator). Receivers see `GET .../me/incoming` and notifications; everyone can chat with fixed questions and stickers.',
    '7. Someone leaving (`POST .../me/leave`) repairs the loop automatically.',
    '',
    '## Endpoints',
    '',
    '| Endpoint | Who |',
    '| --- | --- |',
    ...SECTION_ORDER.flatMap((s) =>
      ENDPOINTS.filter((e) => e.section === s).map((e) => `| \`${e.key}\` | ${e.who} |`),
    ),
    '',
  );

  for (const section of SECTION_ORDER) {
    out.push(`## ${section}`, '');
    for (const e of ENDPOINTS.filter((x) => x.section === section)) {
      out.push(`### \`${e.key}\``, '', `**Who:** ${e.who}`, '', e.summary, '');
      if (e.notes?.length) out.push(...e.notes.map((n) => `- ${n}`), '');
      for (const ex of examples.get(e.key)!) out.push(renderExample(ex), '');
    }
  }

  out.push(
    '## Also served',
    '',
    '- `GET /health` returns `{ "ok": true }`.',
    '- `GET /images/:file` returns a product picture (SVG) from `seed/images`. Only `.svg` product files are served.',
    '',
  );
  return out.join('\n');
}

/** Every route the server has must be documented (so a new endpoint cannot be forgotten). */
export async function routesMissingFromDocs(
  routes: string[],
): Promise<{ undocumented: string[]; unknown: string[] }> {
  const documented = new Set(ENDPOINTS.map((e) => e.key));
  return {
    undocumented: routes.filter((r) => !documented.has(r)),
    unknown: [...documented].filter((d) => !routes.includes(d)),
  };
}

export { listRoutes };

// Run directly: `npm run docs:api`
if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  generateApiDocs()
    .then((md) => {
      mkdirSync(dirname(DOCS_PATH), { recursive: true });
      writeFileSync(DOCS_PATH, md);
      console.log(`Wrote ${DOCS_PATH} (${md.split('\n').length} lines)`);
      process.exit(0);
    })
    .catch((err) => {
      console.error(`docs:api failed: ${err instanceof Error ? err.message : String(err)}`);
      process.exit(1);
    });
}

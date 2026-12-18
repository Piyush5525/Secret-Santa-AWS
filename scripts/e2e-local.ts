/**
 * `npm run e2e`: the whole app with six friends in six cities, over real HTTP on localhost.
 *
 *   six users log in, one organizer, two rules, the draw, six orders, chats, one person leaves
 *   before any order ships (the loop is repaired), the simulator delivers everything, thank-yous,
 *   ops, reminders. Every response is recorded and scanned against the privacy rules at the end.
 *
 * It starts its own DynamoDB Local table and its own API on port 4200 (login codes are captured,
 * the clock can be fast-forwarded), so it needs no setup and never touches your dev data.
 */
import { createApi, type Api } from '../apps/test-ui/src/api';
import { startStack } from './lib/localStack';
import {
  checkMemberResponse,
  checkOrganizerResponse,
  keysIn,
  type Person,
  type Recorded,
} from './lib/privacyScan';

/* eslint-disable @typescript-eslint/no-explicit-any */

const API_PORT = 4200;
const CATEGORY_RING = [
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
];

/** Six friends, six cities, six different states. Everything about each is easy to search for. */
const FRIENDS = [
  {
    first: 'riya',
    name: 'Riya Sharma',
    city: 'Pune',
    address: 'Flat 101, Rose Villa, MG Road',
    pincode: '411001',
    phone: '9811100001',
  },
  {
    first: 'kabir',
    name: 'Kabir Mehta',
    city: 'Delhi',
    address: '22 Lodhi Estate Apartments',
    pincode: '110003',
    phone: '9811100002',
  },
  {
    first: 'meera',
    name: 'Meera Iyer',
    city: 'Chennai',
    address: '7 Beach View Lane, Adyar',
    pincode: '600020',
    phone: '9811100003',
  },
  {
    first: 'arjun',
    name: 'Arjun Nair',
    city: 'Kochi',
    address: '45 Marine Drive Residency',
    pincode: '682031',
    phone: '9811100004',
  },
  {
    first: 'sana',
    name: 'Sana Khan',
    city: 'Kolkata',
    address: '9 Park Street Mansion',
    pincode: '700016',
    phone: '9811100005',
  },
  {
    first: 'dev',
    name: 'Dev Patel',
    city: 'Ahmedabad',
    address: '3 Riverfront Heights',
    pincode: '380009',
    phone: '9811100006',
  },
];

/* ------------------------------- test plumbing ------------------------------- */

const failures: string[] = [];
let checks = 0;
const check = (ok: boolean, message: string) => {
  checks++;
  if (!ok) {
    failures.push(message);
    console.log(`    x ${message}`);
  }
};
const step = (text: string) => console.log(`  - ${text}`);
/** The error code of an API error reply, if it is one. */
const errCode = (res: { body: unknown }): string | undefined => (res.body as any)?.error?.code;
const show = (res: { status: number; body: unknown }) =>
  `HTTP ${res.status} ${JSON.stringify(res.body).slice(0, 160)}`;

function expectStatus<T extends { status: number; body: unknown }>(
  res: T,
  status: number,
  what: string,
): T {
  check(res.status === status, `${what}: expected HTTP ${status}, got ${show(res)}`);
  return res;
}

/** A cycle through every key exactly once (map: who gives to whom). */
function isSingleLoop(map: Map<string, string>): boolean {
  const start = map.keys().next().value as string | undefined;
  if (start === undefined) return false;
  const seen = new Set<string>();
  let cur: string | undefined = start;
  while (cur !== undefined && !seen.has(cur)) {
    seen.add(cur);
    cur = map.get(cur);
  }
  return seen.size === map.size && cur === start && new Set(map.values()).size === map.size;
}

interface Record_ {
  who: string; // user label, or "ops"
  method: string;
  path: string;
  status: number;
  raw: string;
}
const records: Record_[] = [];

interface Friend {
  def: (typeof FRIENDS)[number];
  email: string;
  api: Api;
  token: string | null;
  person: Person;
}

/* ----------------------------------- main ----------------------------------- */

/** The run is reproducible: nicknames, the draw and the repair all come from this seed. */
const DEFAULT_SEED = 20261218;
const SEED = process.env.E2E_SEED === undefined ? DEFAULT_SEED : Number(process.env.E2E_SEED);

async function main() {
  if (!Number.isInteger(SEED)) throw new Error('E2E_SEED must be a whole number, like 42.');
  console.log(`Starting DynamoDB Local and the API (own table, port 4200). Seed ${SEED}`);
  console.log(
    '(repeat this exact run with E2E_SEED=<seed>; try others to vary the draw and repair)',
  );
  const stack = await startStack({ apiPort: API_PORT, name: 'E2E', seed: SEED });
  try {
    await run(stack);
  } finally {
    await stack.stop();
  }
}

async function run(stack: Awaited<ReturnType<typeof startStack>>) {
  /** A client for one person; every call is recorded for the privacy scan at the end. */
  const makeApi = (who: string, holder: { token: string | null }): Api =>
    createApi({
      baseUrl: stack.apiUrl,
      getToken: () => holder.token,
      fetchImpl: (async (url: string, init?: RequestInit) => {
        const res = await fetch(url, init);
        const u = new URL(url);
        records.push({
          who,
          method: init?.method ?? 'GET',
          path: u.pathname + u.search,
          status: res.status,
          raw: await res.clone().text(),
        });
        return res;
      }) as typeof fetch,
    });

  const login = async (who: string, email: string) => {
    const holder = { token: null as string | null };
    const api = makeApi(who, holder);
    expectStatus(await api.startOtp(email), 200, `start OTP for ${who}`);
    const verified = expectStatus(
      await api.verifyOtp(email, stack.lastCode(email)),
      200,
      `verify ${who}`,
    );
    holder.token = verified.body.token;
    return { api, holder };
  };

  /* ------------------------------------------------------------- 1. people */
  console.log('1. Six friends log in');
  const friends: Friend[] = [];
  for (const def of FRIENDS) {
    const email = `${def.first}@e2e.test`;
    const { api, holder } = await login(def.first, email);
    const claims = await stack.ctx.auth.verifyToken(holder.token!);
    friends.push({
      def,
      email,
      api,
      token: holder.token,
      person: {
        label: def.first,
        email,
        userId: claims.userId,
        memberId: '',
        nickname: '',
        realName: def.name,
        city: def.city,
        address: def.address,
        phone: def.phone,
        pincode: def.pincode,
      },
    });
  }
  const ops = await login('ops', 'ops@local.test');
  step('6 users and the ops user logged in with emailed codes');
  const [organizer] = friends as [Friend, ...Friend[]];

  /* ----------------------------------------------------------- 2. the event */
  console.log('2. The organizer creates the event; everyone joins with the invite link');
  const giftDay = new Date(Date.now() + 10 * 86_400_000 + 5.5 * 3_600_000)
    .toISOString()
    .slice(0, 10);
  const created = expectStatus(
    await organizer.api.createEvent({ name: 'Friends Santa', budgetInr: 1000, giftDay }),
    201,
    'create event',
  );
  const eventId: string = created.body.eventId;
  const invite = expectStatus(
    await friends[1]!.api.invite(created.body.inviteCode),
    200,
    'invite preview',
  );
  check(
    Object.keys(invite.body).sort().join() === 'budgetInr,eventName,giftDay',
    'invite preview shows only name, budget, gift day',
  );
  const mine = await organizer.api.myEvents();
  organizer.person.nickname = mine.body.events[0]!.nickname;
  organizer.person.memberId = (await stack.ctx.repo.getMembership(
    organizer.person.userId,
    eventId,
  ))!.memberId;
  for (const f of friends.slice(1)) {
    const joined = expectStatus(
      await f.api.join(created.body.inviteCode),
      200,
      `${f.def.first} joins`,
    );
    f.person.nickname = joined.body.nickname;
    f.person.memberId = joined.body.memberId;
  }
  const nicknames = friends.map((f) => f.person.nickname);
  check(new Set(nicknames).size === 6, 'six different festive nicknames');
  const people = friends.map((f) => f.person);
  step(`event created; joined as ${nicknames.join(', ')}`);

  /* --------------------------------------------------------- 3. profiles */
  console.log('3. Profiles and wishlists');
  for (const [i, f] of friends.entries()) {
    const res = expectStatus(
      await f.api.putProfile(eventId, {
        realName: f.def.name,
        city: f.def.city,
        address: f.def.address,
        pincode: f.def.pincode,
        phone: f.def.phone,
        likes: [0, 1, 2].map((k) => CATEGORY_RING[(i * 3 + k) % 12]!),
        dislikes: [3, 4, 5].map((k) => CATEGORY_RING[(i * 3 + k) % 12]!),
        interestTags: ['reading', 'coffee'],
      }),
      200,
      `profile of ${f.def.first}`,
    );
    check(res.body.profileDone === true, `${f.def.first}'s profile is done`);
  }
  expectStatus(
    await friends[1]!.api.putWishlist(eventId, ['books-01', 'music-02']),
    200,
    'wishlist',
  );
  expectStatus(await friends[4]!.api.putWishlist(eventId, ['games-03']), 200, 'wishlist');
  step('all six profiles saved (each in a different city and state)');

  /* ------------------------------------------------- 4. rules and the draw */
  console.log('4. The organizer adds two rules, checks, and draws');
  const members = expectStatus(
    await organizer.api.organizerMembers(eventId),
    200,
    'organizer members',
  );
  check(
    members.body.members.length === 6 && members.body.members.every((m: any) => m.profileDone),
    'organizer sees 6 members, all with profiles',
  );
  for (const f of friends)
    check(JSON.stringify(members.body).includes(f.def.name), `organizer sees ${f.def.name}`);
  check(
    !nicknames.some((n) => JSON.stringify(members.body).includes(n)),
    'organizer sees no nicknames',
  );
  const id = (i: number) => friends[i]!.person.memberId;
  expectStatus(
    await organizer.api.addRule(eventId, { fromMemberId: id(0), toMemberId: id(1), twoWay: true }),
    201,
    'rule Riya <-> Kabir',
  );
  expectStatus(
    await organizer.api.addRule(eventId, { fromMemberId: id(2), toMemberId: id(3) }),
    201,
    'rule Meera -> Arjun',
  );
  check((await organizer.api.listRules(eventId)).body.rules.length === 2, 'two rules listed');
  check((await organizer.api.drawCheck(eventId)).body.ok === true, 'the draw check is ok');
  const drawn = expectStatus(await organizer.api.draw(eventId), 200, 'draw');
  check(drawn.body.status === 'DRAWN' && drawn.body.memberCount === 6, 'drawn with 6 members');
  const stats0 = (await organizer.api.organizerStats(eventId)).body;
  check(
    stats0.joined === 6 && stats0.profilesDone === 6 && stats0.notOrdered === 6,
    'stats right after the draw',
  );
  step(`drawn; one order-by date for everyone: ${drawn.body.orderBy}`);

  /* ------------------------------------------------------------- 5. matches */
  console.log('5. Everyone sees their match; the loop is one big secret cycle');
  const readLoop = async (who: Friend[]) => {
    const gives = new Map<string, string>();
    for (const f of who) {
      const m = expectStatus(await f.api.match(eventId), 200, `${f.def.first}'s match`);
      gives.set(f.person.nickname, m.body.receiver.nickname);
      check(
        Object.keys(m.body.receiver).sort().join() ===
          'dislikes,interestTags,likes,nickname,wishlist',
        `${f.def.first}'s match shows only nickname and tastes`,
      );
    }
    return gives;
  };
  let gives = await readLoop(friends);
  const byNick = new Map(friends.map((f) => [f.person.nickname, f]));
  check(isSingleLoop(gives), 'one single loop through all six people');
  check(
    [...gives].every(([a, b]) => a !== b),
    'nobody gives to themselves',
  );
  const nick = (i: number) => friends[i]!.person.nickname;
  check(
    gives.get(nick(0)) !== nick(1) && gives.get(nick(1)) !== nick(0),
    'rule respected: Riya and Kabir are not matched',
  );
  check(gives.get(nick(2)) !== nick(3), 'rule respected: Meera does not give to Arjun');
  step('6 matches form one loop and obey both rules');

  /* -------------------------------------------------------------- 6. orders */
  console.log('6. Six orders (with the backend refusing bad ones)');
  const first = friends[0]!;
  const firstMatch = (await first.api.match(eventId)).body;
  const catalogAll = (await first.api.catalog()).body.products;
  const dislikedProduct = catalogAll.find((p: any) =>
    firstMatch.receiver.dislikes.includes(p.category),
  );
  const pricey = catalogAll.find(
    (p: any) => firstMatch.receiver.likes.includes(p.category) && p.priceInr > 1000,
  );
  check(
    errCode(await first.api.placeOrder(eventId, dislikedProduct!.productId)) ===
      'PRODUCT_NOT_ALLOWED',
    'a disliked category is refused by the backend',
  );
  check(
    errCode(await first.api.placeOrder(eventId, pricey!.productId)) === 'OVER_BUDGET',
    'an over-budget gift is refused by the backend',
  );
  const orderIdOf = new Map<Friend, string>();
  for (const [i, f] of friends.entries()) {
    const productId =
      i % 2 === 0
        ? (await f.api.myCatalog(eventId)).body.products[0]!.productId
        : (await f.api.suggestions(eventId)).body.ideas[0]!.product.productId;
    const placed = expectStatus(
      await f.api.placeOrder(eventId, productId),
      201,
      `${f.def.first} orders`,
    );
    orderIdOf.set(f, placed.body.orderId);
  }
  const again = await first.api.placeOrder(
    eventId,
    (await first.api.myCatalog(eventId)).body.products[0]!.productId,
  );
  check(errCode(again) === 'ALREADY_ORDERED', 'a second order is refused');
  const stats1 = (await organizer.api.organizerStats(eventId)).body;
  check(stats1.placed === 6 && stats1.notOrdered === 0, 'stats: 6 placed, 0 missing');
  for (const f of friends) {
    const incoming = (await f.api.incoming(eventId)).body;
    const types = (await f.api.notifications()).body.notifications.map((n: any) => n.type);
    check(
      incoming.status === 'NONE' && !types.includes('GIFT_ON_ITS_WAY'),
      `${f.def.first} sees nothing yet: an order placed by a Santa is invisible to the receiver`,
    );
  }
  step('6 orders placed; bad orders were refused; receivers see nothing yet');

  /* ---------------------------------------------------------------- 7. chats */
  console.log('7. Chats (fixed questions, answers and stickers only)');
  for (const f of friends)
    expectStatus(
      await f.api.postMessage(eventId, 'to-my-receiver', { questionId: 'q-colour' }),
      201,
      `${f.def.first} asks`,
    );
  for (const f of friends) {
    const seen = (await f.api.messages(eventId, 'to-my-santa')).body.messages;
    check(
      seen.length === 1 && seen[0]!.fromRole === 'SANTA',
      `${f.def.first} received one question from "SANTA"`,
    );
    expectStatus(
      await f.api.postMessage(eventId, 'to-my-santa', {
        questionId: 'q-colour',
        answerId: 'q-colour:red',
      }),
      201,
      `${f.def.first} answers`,
    );
  }
  const freeText = await first.api.postMessage(eventId, 'to-my-receiver', {
    text: 'hello',
  } as never);
  check(
    freeText.status === 400 && errCode(freeText) === 'INVALID_MESSAGE',
    'free text is rejected (INVALID_MESSAGE)',
  );
  expectStatus(
    await friends[3]!.api.postMessage(eventId, 'event', { stickerId: 'cheer-cant-wait' }),
    201,
    'event cheer',
  );
  step('questions, answers and a cheer sent; free text refused');

  /* ----------------------------------------------- 8. someone leaves, repair */
  console.log('8. Arjun leaves before any gift ships: the loop is repaired');
  const leaver = friends[3]!;
  const santaOfLeaver = byNick.get([...gives].find(([, to]) => to === leaver.person.nickname)![0])!;
  const receiverOfLeaver = byNick.get(gives.get(leaver.person.nickname)!)!;
  const notesBefore = new Map<Friend, number>();
  for (const f of friends)
    notesBefore.set(f, (await f.api.notifications()).body.notifications.length);
  const before = new Map(gives);

  expectStatus(await leaver.api.leave(eventId), 200, 'Arjun leaves');
  const remaining = friends.filter((f) => f !== leaver);
  gives = await readLoop(remaining);
  check(gives.size === 5, 'five people still give');
  check(![...gives].some(([g, r]) => gives.get(r) === g), 'nobody gives to someone who gives back');
  check(![...gives.values()].includes(leaver.person.nickname), 'nobody gives to Arjun any more');
  check(
    gives.get(nick(0)) !== nick(1) && gives.get(nick(1)) !== nick(0),
    'the Riya/Kabir rule still holds',
  );
  check((await leaver.api.match(eventId)).status === 403, 'Arjun can no longer see anything');

  const changed = remaining.filter(
    (f) => before.get(f.person.nickname) !== gives.get(f.person.nickname),
  );
  check(changed.includes(santaOfLeaver), "the leaver's Santa got a new person");
  // The repair changes one giver (direct) or three (three-way splice); both keep ONE loop.
  // Two givers (a swap into loops of 3+) or more (a redraw) are the rarer last resorts.
  if (changed.length === 1 || changed.length === 3) {
    check(
      isSingleLoop(gives),
      `the five who are left still form one single loop (${changed.length} changed)`,
    );
  }
  check(changed.length >= 1 && changed.length <= 5, `${changed.length} giver(s) changed`);
  for (const f of remaining) {
    const notes = (await f.api.notifications()).body.notifications;
    const fresh = notes.slice(0, notes.length - notesBefore.get(f)!);
    const told = fresh.some((n: any) => /match has changed|someone new to gift/i.test(n.text));
    check(
      told === changed.includes(f),
      `${f.def.first} ${changed.includes(f) ? 'was' : 'was not'} told "your match changed"`,
    );
    if (f === receiverOfLeaver)
      check(
        fresh.some((n: any) => n.text === 'Your gift is being re-sent.'),
        'the receiver of the leaver is told "Your gift is being re-sent."',
      );
    else
      check(
        !fresh.some((n: any) => n.text === 'Your gift is being re-sent.'),
        `${f.def.first} got no re-send notice`,
      );
  }
  const cancelled = 1 + changed.length; // the leaver's order and one per re-pointed giver
  const opsAfterLeave = (await ops.api.opsOrders()).body.orders;
  check(
    opsAfterLeave.length === 6 - cancelled,
    `ops lists ${6 - cancelled} live orders (cancelled ones are gone)`,
  );
  const stats2 = (await organizer.api.organizerStats(eventId)).body;
  check(
    stats2.joined === 5 && stats2.placed === 6 - cancelled && stats2.notOrdered === cancelled - 1,
    'organizer stats after the leave',
  );
  const orgMembers = (await organizer.api.organizerMembers(eventId)).body.members;
  check(
    orgMembers.filter((m: any) => m.status === 'LEFT').length === 1,
    'organizer sees that one member left',
  );
  for (const f of changed) {
    const catalog = (await f.api.myCatalog(eventId)).body.products;
    expectStatus(
      await f.api.placeOrder(eventId, catalog[0]!.productId),
      201,
      `${f.def.first} orders again for the new receiver`,
    );
  }
  check(
    (await ops.api.opsOrders()).body.orders.length === 5,
    'five live orders again, one per remaining giver',
  );
  step(
    `repaired: ${changed.length} giver(s) got a new receiver; ${cancelled} unshipped orders cancelled and re-placed`,
  );

  /* ------------------------------------------------------------ 9. delivery */
  console.log('9. The simulator delivers everything');
  for (let round = 1; round <= 3; round++) {
    stack.advanceClock(31_000);
    const run = expectStatus(await ops.api.devRunFulfilment(), 200, `simulator run ${round}`);
    check(
      run.body.advanced === 5,
      `run ${round} moved all five orders one step (moved ${run.body.advanced})`,
    );
    if (round === 1) {
      // packed: now (and not at the Santas' clicks) every receiver hears "on its way", with a day only
      for (const f of remaining) {
        const incoming = (await f.api.incoming(eventId)).body;
        const types = (await f.api.notifications()).body.notifications.map((n: any) => n.type);
        check(
          incoming.status === 'ON_ITS_WAY' &&
            /^\d{4}-\d{2}-\d{2}$/.test(incoming.date ?? '') &&
            types.includes('GIFT_ON_ITS_WAY'),
          `${f.def.first} hears "on its way" when the gift is packed, with a date only`,
        );
      }
    }
  }
  for (const f of remaining) {
    const incoming = (await f.api.incoming(eventId)).body;
    check(
      incoming.status === 'DELIVERED' && !!incoming.product?.title,
      `${f.def.first}'s gift arrived and is shown`,
    );
    expectStatus(
      await f.api.postMessage(eventId, 'to-my-santa', { stickerId: 'thank-you-santa' }),
      201,
      `${f.def.first} says thanks`,
    );
    const reacted = await f.api.react(eventId, 'loved-it');
    expectStatus(reacted, 200, `${f.def.first} sends an unboxing reaction`);
    check(reacted.body.myReaction?.id === 'loved-it', `${f.def.first} sees their own reaction`);
    expectStatus(await f.api.react(eventId, 'big-hug'), 409, `${f.def.first} cannot react twice`);
  }
  for (const f of remaining) {
    const myOrder = (await f.api.match(eventId)).body.myOrder;
    check(
      myOrder?.reaction?.id === 'loved-it' && Object.keys(myOrder.reaction).length === 3,
      `${f.def.first} (as Santa) sees the unboxing reaction, with no date`,
    );
    const thanks = (await f.api.messages(eventId, 'to-my-receiver')).body.messages;
    check(
      thanks.some((m: any) => m.stickerId === 'thank-you-santa' && m.fromRole === 'RECEIVER'),
      `${f.def.first}'s Santa got a thank-you from "RECEIVER"`,
    );
    const notes = (await f.api.notifications()).body.notifications;
    check(
      notes.some((n: any) => n.type === 'GIFT_ARRIVED'),
      `${f.def.first} got an "arrived" notification`,
    );
    check(
      notes.filter((n: any) => n.type === 'ORDER_UPDATE').length >= 3,
      `${f.def.first} (as Santa) heard about packed, shipped and delivered`,
    );
    expectStatus(await f.api.readNotifications(), 200, 'mark read');
  }
  const stats3 = (await organizer.api.organizerStats(eventId)).body;
  check(
    stats3.delivered === 5 && stats3.placed === 0 && stats3.shipped === 0,
    'organizer stats: 5 delivered',
  );
  step('all five gifts delivered; thank-yous, unboxing reactions and notifications as expected');

  /* ---------------------------------------------------- 9b. guess your Santa */
  console.log('9b. Guess your Santa');
  const santaOfFriend = new Map<Friend, Friend>();
  for (const f of remaining) {
    const to = (await f.api.match(eventId)).body.receiver.nickname;
    santaOfFriend.set(
      remaining.find((r) => r.person.nickname === to)!,
      f,
    );
  }
  check(santaOfFriend.size === remaining.length, 'everyone left has exactly one Santa');
  for (const f of remaining) {
    const state = (await f.api.reveal(eventId)).body;
    check(
      JSON.stringify(state) === JSON.stringify({ revealed: false, canGuess: true, guessed: false }),
      `${f.def.first} may guess (and nothing else is shown yet)`,
    );
  }
  // one guesses the full name, one the first name only, one guesses wrong, the rest do not guess
  const [byFullName, byFirstName, wrongGuesser] = remaining as [Friend, Friend, Friend];
  const santaName = (f: Friend) => santaOfFriend.get(f)!.def.name;
  const notMySanta = remaining.find(
    (x) => x !== wrongGuesser && x !== santaOfFriend.get(wrongGuesser),
  )!;
  const guesses: Array<[Friend, string]> = [
    [byFullName, santaName(byFullName).toLowerCase()],
    [byFirstName, santaName(byFirstName).split(' ')[0]!],
    [wrongGuesser, notMySanta.def.name],
  ];
  for (const [f, name] of guesses) {
    const g = expectStatus(await f.api.guess(eventId, name), 200, `${f.def.first} guesses`);
    check(
      JSON.stringify(g.body) ===
        JSON.stringify({ revealed: false, canGuess: false, guessed: true }),
      `${f.def.first}'s reply does not say whether the guess was right`,
    );
  }
  check(
    errCode(await byFullName.api.guess(eventId, 'Someone Else')) === 'ALREADY_GUESSED',
    'a second guess is refused',
  );
  const notOrganizer = remaining.find((f) => f !== organizer)!;
  expectStatus(await notOrganizer.api.revealNow(eventId), 403, 'only the organizer can reveal');
  expectStatus(await organizer.api.revealNow(eventId), 200, 'the organizer reveals the Santas');
  for (const f of remaining) {
    const r = (await f.api.reveal(eventId)).body as any;
    const raw = JSON.stringify(r);
    const expectRight =
      f === byFullName || f === byFirstName ? true : f === wrongGuesser ? false : null;
    check(
      r.revealed === true &&
        r.mySecretSanta?.nickname === santaOfFriend.get(f)!.person.nickname &&
        r.guessedRight === expectRight,
      `${f.def.first} sees their Santa's nickname and whether they guessed right`,
    );
    check(
      r.leaderboard.guesses === 3 &&
        r.leaderboard.correct === 2 &&
        r.leaderboard.detectives.map((d: any) => d.nickname).join() ===
          [byFullName, byFirstName].map((d) => d.person.nickname).join(),
      `${f.def.first} sees the leaderboard (2 of 3 right, first guess first)`,
    );
    check(
      remaining.every((x) => !raw.includes(x.def.name)) && !/\d{4}-\d{2}-\d{2}/.test(raw),
      `${f.def.first}'s reveal shows no real names and no dates`,
    );
    const notes = (await f.api.notifications()).body.notifications;
    check(
      notes.filter((n: any) => n.type === 'SANTA_REVEALED').length === 1,
      `${f.def.first} got one "Santas revealed" notification`,
    );
  }
  check(
    errCode(await organizer.api.revealNow(eventId)) === 'ALREADY_REVEALED',
    'revealing twice is refused',
  );
  step('guesses stayed secret until the reveal; results and leaderboard as expected');

  /* ----------------------------------------------------------------- 10. ops */
  console.log('10. Ops and demo helpers');
  const shipments = (await ops.api.opsOrders()).body.orders;
  const shippedTo = new Set(shipments.map((o: any) => o.shipTo.address));
  const wanted = new Set(remaining.map((f) => f.def.address));
  check(
    shipments.length === 5 &&
      [...wanted].every((a) => shippedTo.has(a)) &&
      !shippedTo.has(leaver.def.address),
    "ops ships to the five remaining receivers' addresses, not Arjun's",
  );
  check(
    shipments.every(
      (o: any) => o.parcelLabel === 'From: Secret Santa, Sorted' && o.status === 'DELIVERED',
    ),
    'every parcel is labelled "From: Secret Santa, Sorted"',
  );
  check(
    !keysIn(shipments).has('giverId') && !keysIn(shipments).has('nickname'),
    'ops list has no giver info',
  );
  expectStatus(await ops.api.devRunReminders(true), 200, 'forced reminders');
  check(
    (await organizer.api.opsOrders()).status === 403,
    'a regular user cannot use ops endpoints',
  );
  step('ops list is right and gives no giver info');

  /* ------------------------------------------------------- 11. privacy scan */
  console.log('11. Privacy scan of every recorded response');
  let scanned = 0;
  const problems: string[] = [];
  const labelOf = (who: string) => people.find((p) => p.label === who);
  for (const r of records) {
    const viewer = labelOf(r.who);
    if (!viewer) continue; // the ops user is checked separately
    const path = r.path.split('?')[0]!;
    const rec: Recorded = {
      viewer,
      where: `${r.method} ${path.replace(eventId, ':id')}`,
      raw: r.raw,
    };
    scanned++;
    if (/\/organizer\/|\/rules|\/draw/.test(path)) {
      if (viewer === organizer.person)
        problems.push(...checkOrganizerResponse(rec, people, { allowMemberIds: true }));
      continue;
    }
    if (path.startsWith('/auth/') || (path.startsWith('/invites/') && r.method === 'GET')) continue;
    let json: any = null;
    try {
      json = JSON.parse(r.raw);
    } catch {
      /* error pages: nothing to parse */
    }
    const own = /\/me\/profile|\/join$/.test(path);
    const nicknamesAllowed = path.endsWith('/threads/event/messages')
      ? nicknames
      : json?.receiver?.nickname
        ? [json.receiver.nickname]
        : path.endsWith('/reveal') && json?.revealed === true
          ? // after reveal day: my own Santa and the leaderboard detectives, checked in step 9b
            [
              ...(json.mySecretSanta ? [json.mySecretSanta.nickname] : []),
              ...json.leaderboard.detectives.map((d: any) => d.nickname),
            ]
          : [];
    problems.push(
      ...checkMemberResponse(rec, people, {
        allowedNicknames: nicknamesAllowed,
        ...(own ? { ownData: true } : {}),
        // joining returns the new member's OWN memberId (the one thing they need to know)
        ...(path.endsWith('/join') ? { allowKeys: ['memberId'] } : {}),
        ...(path === '/constants' ? { skipCities: true, skipKeys: true } : {}),
      }),
    );
  }
  // ops sees addresses by design, but never nicknames, ids, emails or the giver
  for (const r of records.filter((x) => x.who === 'ops' && x.path.startsWith('/ops/orders'))) {
    scanned++;
    for (const p of people) {
      for (const [field, value] of [
        ['nickname', p.nickname],
        ['memberId', p.memberId],
        ['userId', p.userId],
        ['email', p.email],
      ] as const) {
        if (value && r.raw.includes(value)) problems.push(`ops response has ${p.label}'s ${field}`);
      }
    }
  }
  for (const p of problems) check(false, p);
  check(scanned > 100, `scanned a good number of responses (${scanned})`);
  step(
    `${scanned} responses scanned: ${problems.length === 0 ? 'no private detail reached anyone it should not' : `${problems.length} problems`}`,
  );
}

main()
  .then(() => {
    console.log('');
    if (failures.length > 0) {
      console.log(`E2E FAILED: ${failures.length} of ${checks} checks failed.`);
      process.exitCode = 1;
    } else {
      console.log(`E2E PASSED: ${checks} checks, ${records.length} API calls.`);
    }
  })
  .catch((err) => {
    console.error(
      `E2E CRASHED: ${err instanceof Error ? (err.stack ?? err.message) : String(err)}`,
    );
    process.exitCode = 1;
  })
  .finally(() => process.exit(process.exitCode ?? 0));

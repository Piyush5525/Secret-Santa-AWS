import { mulberry32 } from '@sss/core';
import type { AppConfig } from '../src/config';
import { createContext, type Context } from '../src/context';
import type { Mailer, MailMessage } from '../src/ports/mailer';
import { createRouter } from '../src/router';
import { loadProducts } from '../../../seed/catalog';
import { createTestRepo, TEST_DB } from './helpers';

export class FakeMailer implements Mailer {
  sent: MailMessage[] = [];
  async send(m: MailMessage) {
    this.sent.push(m);
  }
  lastCodeFor(email: string): string {
    const mail = [...this.sent].reverse().find((m) => m.to === email);
    if (!mail) throw new Error(`no mail for ${email}`);
    return mail.text;
  }
}

export interface Api {
  status: number;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  body: any;
  raw: string;
}

export interface TestUser {
  email: string;
  token: string;
  /** Set once they are in an event. */
  memberId?: string;
  nickname?: string;
}

export const GIFT_DAY = '2026-12-25';
export const CITIES = [
  ['Pune', 'Maharashtra'],
  ['Delhi', 'Delhi'],
  ['Chennai', 'Tamil Nadu'],
  ['Kolkata', 'West Bengal'],
  ['Jaipur', 'Rajasthan'],
  ['Hyderabad', 'Telangana'],
  ['Kochi', 'Kerala'],
  ['Patna', 'Bihar'],
] as const;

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

/** Everything an API test needs: the real router over a real (temporary) DynamoDB table. */
export async function createTestApi() {
  const { repo, tableName, cleanup } = await createTestRepo();
  await repo.putProducts(loadProducts());

  const config: AppConfig = {
    appEnv: 'local',
    port: 0,
    tableName,
    region: TEST_DB.region,
    dynamoEndpoint: TEST_DB.dynamoEndpoint!,
    accessKeyId: 'local',
    secretAccessKey: 'local',
    tokenSecret: 'test-token-secret',
    opsEmails: ['ops@local.test'],
    fulfilmentSpeed: 'demo',
    webOrigin: 'http://localhost:5173',
    webOrigins: ['http://localhost:5173', 'http://localhost:5174'],
  };
  const mailer = new FakeMailer();
  const clock = { now: new Date('2026-12-10T06:00:00.000Z') }; // 11:30 in India
  const logs: string[] = [];
  const ctx: Context = createContext(config, {
    repo,
    mailer,
    // Ticks 1 ms per call, like a real clock, so things created one after another sort in order.
    now: () => (clock.now = new Date(clock.now.getTime() + 1)),
    random: mulberry32(2026),
    log: (line) => logs.push(line),
  });
  const router = createRouter(ctx);

  async function call(
    method: string,
    path: string,
    opts: { token?: string; body?: unknown; rawBody?: string } = {},
  ): Promise<Api> {
    // Like the real server: the query string is not part of the path.
    const [pathname = '', queryString = ''] = path.split('?');
    const res = await router.handle({
      rawPath: pathname,
      queryStringParameters: Object.fromEntries(new URLSearchParams(queryString)),
      headers: opts.token ? { authorization: `Bearer ${opts.token}` } : {},
      body: opts.rawBody ?? (opts.body === undefined ? null : JSON.stringify(opts.body)),
      requestContext: { http: { method } },
    });
    return { status: res.statusCode, body: JSON.parse(res.body), raw: res.body };
  }

  let emailCounter = 0;
  // Named accounts (like the ops user) log in once per test run: the 30-second code cooldown
  // would otherwise refuse the second login. Unnamed users are always new.
  const namedSessions = new Map<string, TestUser>();
  async function freshToken(address: string): Promise<string> {
    const start = await call('POST', '/auth/start', { body: { email: address } });
    if (start.status !== 200) throw new Error(`start failed ${start.raw}`);
    const verify = await call('POST', '/auth/verify', {
      body: { email: address, code: mailer.lastCodeFor(address) },
    });
    if (verify.status !== 200) throw new Error(`verify failed ${verify.raw}`);
    return verify.body.token;
  }
  async function login(email?: string): Promise<TestUser> {
    const named = email !== undefined;
    if (named && namedSessions.has(email)) return namedSessions.get(email)!;
    const address = email ?? `user${++emailCounter}@example.com`;
    const user: TestUser = { email: address, token: await freshToken(address) };
    if (named) namedSessions.set(address, user);
    return user;
  }
  /** A new token for the same user, for tests that move the clock past the 12-hour expiry. */
  async function relogin(user: TestUser): Promise<TestUser> {
    user.token = await freshToken(user.email);
    return user;
  }

  /** A complete, valid profile. Each index gets its own city, tastes and a recognisable name. */
  function profileFor(i: number) {
    const [city] = CITIES[i % CITIES.length]!;
    return {
      realName: `Person${i} Lastname${i}`,
      city,
      address: `${10 + i} Secret Lane Number ${i}`,
      pincode: '411001',
      phone: `98765432${String(10 + i)}`,
      likes: [0, 1, 2].map((k) => CATEGORY_RING[(i * 3 + k) % 12]),
      dislikes: [3, 4, 5].map((k) => CATEGORY_RING[(i * 3 + k) % 12]),
      interestTags: ['reading', 'coffee'],
    };
  }

  /** Creates an event with an organizer and `n - 1` joiners. Nobody has a profile yet. */
  async function createEvent(n: number, over: { budgetInr?: number } = {}) {
    const users: TestUser[] = [];
    for (let i = 0; i < n; i++) users.push(await login());
    const organizer = users[0]!;
    const created = await call('POST', '/events', {
      token: organizer.token,
      body: { name: 'Test Santa', budgetInr: over.budgetInr ?? 1000, giftDay: GIFT_DAY },
    });
    if (created.status !== 201) throw new Error(`create failed ${created.raw}`);
    const { eventId, inviteCode } = created.body;
    const me = await call('GET', '/me/events', { token: organizer.token });
    organizer.nickname = me.body.events.find(
      (e: { eventId: string }) => e.eventId === eventId,
    ).nickname;
    for (const u of users.slice(1)) {
      const joined = await call('POST', `/invites/${inviteCode}/join`, { token: u.token });
      if (joined.status !== 200) throw new Error(`join failed ${joined.raw}`);
      u.memberId = joined.body.memberId;
      u.nickname = joined.body.nickname;
    }
    const claims = await ctx.auth.verifyToken(organizer.token);
    organizer.memberId = (await repo.getMembership(claims.userId, eventId))!.memberId;
    return { users, organizer, eventId: eventId as string, inviteCode: inviteCode as string };
  }

  async function fillProfiles(eventId: string, users: TestUser[]) {
    for (let i = 0; i < users.length; i++) {
      const res = await call('PUT', `/events/${eventId}/me/profile`, {
        token: users[i]!.token,
        body: profileFor(i),
      });
      if (res.status !== 200) throw new Error(`profile failed ${res.raw}`);
    }
  }

  /** An event that is created, filled in and drawn. */
  async function drawnEvent(n: number, over: { budgetInr?: number } = {}) {
    const ev = await createEvent(n, over);
    await fillProfiles(ev.eventId, ev.users);
    const res = await call('POST', `/events/${ev.eventId}/draw`, { token: ev.organizer.token });
    if (res.status !== 200) throw new Error(`draw failed ${res.raw}`);
    return { ...ev, draw: res.body };
  }

  /** Who each user gives to, by nickname, read through the API as each user. */
  async function whoGivesToWhom(eventId: string, users: TestUser[]) {
    const map = new Map<string, string>();
    for (const u of users) {
      const m = await call('GET', `/events/${eventId}/me/match`, { token: u.token });
      if (m.status === 200) map.set(u.nickname!, m.body.receiver.nickname);
    }
    return map;
  }

  return {
    ctx,
    repo,
    config,
    mailer,
    clock,
    logs,
    call,
    login,
    relogin,
    createEvent,
    fillProfiles,
    drawnEvent,
    whoGivesToWhom,
    profileFor,
    cleanup,
  };
}

export type TestApi = Awaited<ReturnType<typeof createTestApi>>;

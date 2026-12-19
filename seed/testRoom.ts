// `npm run seed:room`: two test rooms for trying the whole app by yourself, with 5 dummy people each.
//   HOSTROOM : YOU are the organizer. 5 bots have joined and finished their profiles. Fill in your own
//              profile, then press Draw.
//   PLAYROOM : YOU are a player. A bot is the organizer, everyone has a profile and the draw is done,
//              so you can see your match and pick a gift.
// It uses the real API code in-process (no emails are sent). Your email: --email=you@example.com
// Safe to run again: a room that already exists is left alone. Nothing is ever deleted.
import { createRouter } from '../services/api/src/router';
import { loadConfig, loadDbConfig } from '../services/api/src/config';
import { createContext } from '../services/api/src/context';
import { createClients, DynamoRepository, ensureTable } from '../services/api/src/repo';

const HOST_CODE = 'HOSTROOM';
const PLAY_CODE = 'PLAYROOM';

interface Bot {
  email: string;
  name: string;
  city: string;
  address: string;
  pincode: string;
  phone: string;
  likes: string[];
  dislikes: string[];
  tags: string[];
}

const BOTS: Bot[] = [
  { email: 'hana@test.local', name: 'Hana Host', city: 'Pune', address: '12 Rose Villa, MG Road', pincode: '411001', phone: '9876500011', likes: ['Books', 'Stationery', 'Food and chocolates'], dislikes: ['Fitness', 'Plants', 'Fashion'], tags: ['reading', 'coffee'] },
  { email: 'asha@test.local', name: 'Asha Verma', city: 'Delhi', address: '22 Lodhi Estate Apartments', pincode: '110003', phone: '9876500012', likes: ['Tech gadgets', 'Music', 'Games'], dislikes: ['Beauty and skincare', 'Home decor', 'Handmade'], tags: ['music', 'coding'] },
  { email: 'dev@test.local', name: 'Dev Nair', city: 'Mumbai', address: '5 Marine Drive, Churchgate', pincode: '400020', phone: '9876500013', likes: ['Games', 'Food and chocolates', 'Tech gadgets'], dislikes: ['Fashion', 'Plants', 'Stationery'], tags: ['gaming', 'cooking'] },
  { email: 'meera@test.local', name: 'Meera Iyer', city: 'Chennai', address: '9 Besant Nagar Beach Road', pincode: '600090', phone: '9876500014', likes: ['Plants', 'Handmade', 'Home decor'], dislikes: ['Tech gadgets', 'Games', 'Fitness'], tags: ['gardening', 'painting'] },
  { email: 'arjun@test.local', name: 'Arjun Rao', city: 'Bengaluru', address: '44 Indiranagar 100ft Road', pincode: '560038', phone: '9876500015', likes: ['Fitness', 'Music', 'Fashion'], dislikes: ['Books', 'Stationery', 'Handmade'], tags: ['gym', 'sneakers'] },
  { email: 'zoya@test.local', name: 'Zoya Khan', city: 'Hyderabad', address: '31 Banjara Hills Road No. 3', pincode: '500034', phone: '9876500016', likes: ['Beauty and skincare', 'Books', 'Fashion'], dislikes: ['Games', 'Tech gadgets', 'Fitness'], tags: ['skincare', 'k-drama'] },
];

const USER_PROFILE = {
  realName: 'Test Player',
  city: 'Pune',
  address: '7 Sample Street, Koregaon Park',
  pincode: '411001',
  phone: '9876500099',
  likes: ['Books', 'Music', 'Games'],
  dislikes: ['Fashion', 'Plants', 'Handmade'],
  interestTags: ['reading', 'music'],
};

async function main() {
  const email = (process.argv.find((a) => a.startsWith('--email='))?.split('=')[1] ?? 'tanishq7410@gmail.com').trim().toLowerCase();
  const dbCfg = loadDbConfig();
  const config = loadConfig();
  const { raw, doc } = createClients(dbCfg);
  await ensureTable(raw, dbCfg.tableName);
  const repo = new DynamoRepository(doc, dbCfg.tableName);

  const mails: Array<{ to: string; text: string }> = [];
  let nextInvite = HOST_CODE;
  const ctx = createContext(config, {
    repo,
    mailer: { send: async (m) => void mails.push({ to: m.to, text: m.text }) },
    log: () => undefined,
    newInviteCode: () => nextInvite,
  });
  const router = createRouter(ctx);

  const tokens = new Map<string, string>();
  const login = async (who: string) => {
    if (!tokens.has(who)) {
      await ctx.auth.startOtp(who);
      const code = [...mails].reverse().find((m) => m.to === who)!.text;
      tokens.set(who, (await ctx.auth.verifyOtp(who, code)).token);
    }
    return tokens.get(who)!;
  };
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const call = async (who: string, method: string, path: string, body?: unknown): Promise<any> => {
    const res = await router.handle({
      rawPath: path,
      headers: { authorization: `Bearer ${await login(who)}`, 'content-type': 'application/json' },
      body: body === undefined ? null : JSON.stringify(body),
      requestContext: { http: { method } },
    });
    if (res.statusCode >= 400) throw new Error(`${method} ${path} -> ${res.statusCode} ${res.body}`);
    return res.body ? JSON.parse(res.body) : null;
  };
  const profileBody = (b: Bot) => ({
    realName: b.name,
    city: b.city,
    address: b.address,
    pincode: b.pincode,
    phone: b.phone,
    likes: b.likes,
    dislikes: b.dislikes,
    interestTags: b.tags,
  });
  const giftDay = new Date(Date.now() + 14 * 86_400_000).toISOString().slice(0, 10);

  /* ---- HOSTROOM: you organize, 5 bots join ---- */
  if (await repo.getEventIdByInvite(HOST_CODE)) {
    console.log(`[room] ${HOST_CODE} already exists`);
  } else {
    nextInvite = HOST_CODE;
    const { eventId } = await call(email, 'POST', '/events', { name: 'Organizer Room (you host)', budgetInr: 1000, giftDay });
    for (const bot of BOTS.slice(0, 5)) {
      await call(bot.email, 'POST', `/invites/${HOST_CODE}/join`);
      await call(bot.email, 'PUT', `/events/${eventId}/me/profile`, profileBody(bot));
    }
    console.log(`[room] created ${HOST_CODE}: you are the ORGANIZER, 5 bots joined`);
  }

  /* ---- PLAYROOM: a bot organizes, you play, already drawn ---- */
  if (await repo.getEventIdByInvite(PLAY_CODE)) {
    console.log(`[room] ${PLAY_CODE} already exists`);
  } else {
    nextInvite = PLAY_CODE;
    const host = BOTS[0]!;
    const { eventId } = await call(host.email, 'POST', '/events', { name: 'Player Room (you play)', budgetInr: 1000, giftDay });
    await call(host.email, 'PUT', `/events/${eventId}/me/profile`, profileBody(host));
    for (const bot of BOTS.slice(1)) {
      await call(bot.email, 'POST', `/invites/${PLAY_CODE}/join`);
      await call(bot.email, 'PUT', `/events/${eventId}/me/profile`, profileBody(bot));
    }
    await call(email, 'POST', `/invites/${PLAY_CODE}/join`);
    await call(email, 'PUT', `/events/${eventId}/me/profile`, USER_PROFILE);
    await call(host.email, 'POST', `/events/${eventId}/draw`);
    console.log(`[room] created ${PLAY_CODE}: bot organizer, you + 5 bots, draw already done`);
  }
  console.log(`[room] both rooms are on the dashboard of ${email}. Log in with that email.`);
}

main().catch((err) => {
  console.error(`[room] failed: ${(err as Error).message}`);
  process.exit(1);
});

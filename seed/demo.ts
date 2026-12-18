/**
 * The demo event: six friends in six cities, profiles filled in, ready for the organizer to draw.
 * Created straight in the database. The user ids are the same ones the login derives from each
 * email (HMAC of TOKEN_SECRET), so when a friend logs in with their email they are already in
 * the event. The login code appears in the API terminal as usual.
 */
import { generateNickname } from '@sss/core';
import {
  CITIES,
  type Category,
  type InterestTag,
  type MemberRecord,
  type Random,
} from '@sss/shared';
import { localUserId } from '../services/api/src/adapters/local/localAuth';
import type { Repository } from '../services/api/src/ports/repository';
import { todayInIndia } from '../services/api/src/services/dates';

/** Fixed, so running the demo seed twice does not create a second event. */
export const DEMO_INVITE = 'SANTA234';
export const DEMO_BUDGET_INR = 1000;

interface Friend {
  first: string;
  name: string;
  city: string;
  address: string;
  pincode: string;
  phone: string;
  likes: Category[];
  dislikes: Category[];
  tags: InterestTag[];
  wishlist: string[];
}

export const DEMO_FRIENDS: Friend[] = [
  {
    first: 'riya',
    name: 'Riya Sharma',
    city: 'Pune',
    address: 'Flat 101, Rose Villa, MG Road',
    pincode: '411001',
    phone: '9876500001',
    likes: ['Books', 'Stationery', 'Food and chocolates'],
    dislikes: ['Fashion', 'Fitness', 'Plants'],
    tags: ['reading', 'journaling', 'coffee'],
    wishlist: [],
  },
  {
    first: 'kabir',
    name: 'Kabir Mehta',
    city: 'Delhi',
    address: '22 Lodhi Estate Apartments',
    pincode: '110003',
    phone: '9876500002',
    likes: ['Tech gadgets', 'Music', 'Games'],
    dislikes: ['Beauty and skincare', 'Home decor', 'Handmade'],
    tags: ['gaming', 'music', 'coding'],
    wishlist: ['tech-02', 'music-02'],
  },
  {
    first: 'meera',
    name: 'Meera Iyer',
    city: 'Chennai',
    address: '7 Beach View Lane, Adyar',
    pincode: '600020',
    phone: '9876500003',
    likes: ['Home decor', 'Plants', 'Handmade'],
    dislikes: ['Tech gadgets', 'Games', 'Fitness'],
    tags: ['gardening', 'painting', 'tea'],
    wishlist: [],
  },
  {
    first: 'arjun',
    name: 'Arjun Nair',
    city: 'Kochi',
    address: '45 Marine Drive Residency',
    pincode: '682031',
    phone: '9876500004',
    likes: ['Fitness', 'Music', 'Food and chocolates'],
    dislikes: ['Stationery', 'Fashion', 'Home decor'],
    tags: ['gym', 'cricket', 'coffee'],
    wishlist: [],
  },
  {
    first: 'sana',
    name: 'Sana Khan',
    city: 'Kolkata',
    address: '9 Park Street Mansion',
    pincode: '700016',
    phone: '9876500005',
    likes: ['Beauty and skincare', 'Fashion', 'Books'],
    dislikes: ['Games', 'Tech gadgets', 'Fitness'],
    tags: ['skincare', 'fashion', 'k-drama'],
    wishlist: ['beauty-03'],
  },
  {
    first: 'dev',
    name: 'Dev Patel',
    city: 'Ahmedabad',
    address: '3 Riverfront Heights',
    pincode: '380009',
    phone: '9876500006',
    likes: ['Games', 'Tech gadgets', 'Food and chocolates'],
    dislikes: ['Books', 'Plants', 'Handmade'],
    tags: ['board games', 'puzzles', 'football'],
    wishlist: [],
  },
];

export const demoEmail = (f: Friend) => `${f.first}@demo.test`;

export interface DemoOptions {
  /** TOKEN_SECRET, so the user ids match what the login produces. */
  tokenSecret: string;
  now?: () => Date;
  random?: Random;
  newId?: () => string;
}

export interface DemoResult {
  created: boolean;
  eventId: string;
  inviteCode: string;
  friends: Array<{
    name: string;
    email: string;
    city: string;
    nickname: string;
    organizer: boolean;
  }>;
}

export async function seedDemo(repo: Repository, options: DemoOptions): Promise<DemoResult> {
  const now = options.now ?? (() => new Date());
  const random = options.random ?? Math.random;
  const newId = options.newId ?? (() => crypto.randomUUID());

  const existing = await repo.getEventIdByInvite(DEMO_INVITE);
  if (existing) {
    const members = await repo.listMembers(existing);
    return {
      created: false,
      eventId: existing,
      inviteCode: DEMO_INVITE,
      friends: await Promise.all(
        DEMO_FRIENDS.map(async (f) => {
          const userId = localUserId(options.tokenSecret, demoEmail(f));
          const link = await repo.getMembership(userId, existing);
          const m = members.find((x) => x.memberId === link?.memberId);
          return {
            name: f.name,
            email: demoEmail(f),
            city: f.city,
            nickname: m?.nickname ?? '?',
            organizer: m?.role === 'ORGANIZER',
          };
        }),
      ),
    };
  }

  const eventId = newId();
  const taken = new Set<string>();
  const members: Array<{ friend: Friend; member: MemberRecord }> = DEMO_FRIENDS.map((friend, i) => {
    const nickname = generateNickname(taken, random);
    taken.add(nickname);
    return {
      friend,
      member: {
        eventId,
        memberId: newId(),
        userId: localUserId(options.tokenSecret, demoEmail(friend)),
        nickname,
        status: 'ACTIVE' as const,
        profileDone: false,
        role: i === 0 ? ('ORGANIZER' as const) : ('MEMBER' as const),
      },
    };
  });

  const today = todayInIndia(now());
  const giftDay = new Date(Date.parse(`${today}T00:00:00Z`) + 10 * 86_400_000)
    .toISOString()
    .slice(0, 10);
  await repo.createEvent(
    {
      eventId,
      name: 'Friends Santa (demo)',
      budgetInr: DEMO_BUDGET_INR,
      giftDay,
      orderBy: null,
      status: 'OPEN',
      inviteCode: DEMO_INVITE,
      organizerMemberId: members[0]!.member.memberId,
      createdAt: now().toISOString(),
    },
    members[0]!.member,
  );
  for (const { member } of members.slice(1)) await repo.addMember(member);

  for (const { friend, member } of members) {
    const city = CITIES.find((c) => c.name === friend.city)!;
    await repo.saveProfile(
      eventId,
      member.memberId,
      {
        realName: friend.name,
        city: city.name,
        state: city.state,
        address: friend.address,
        pincode: friend.pincode,
        phone: friend.phone,
      },
      { likes: friend.likes, dislikes: friend.dislikes, interestTags: friend.tags },
    );
    if (friend.wishlist.length > 0) {
      await repo.setWishlist(member.memberId, friend.wishlist, now().toISOString());
    }
  }

  return {
    created: true,
    eventId,
    inviteCode: DEMO_INVITE,
    friends: members.map(({ friend, member }) => ({
      name: friend.name,
      email: demoEmail(friend),
      city: friend.city,
      nickname: member.nickname,
      organizer: member.role === 'ORGANIZER',
    })),
  };
}

/** The text printed after seeding, so the next step is obvious. */
export function describeDemo(result: DemoResult): string {
  const rows = result.friends
    .map(
      (f) =>
        `    ${f.email.padEnd(18)} ${f.name.padEnd(13)} ${f.city.padEnd(10)} ${f.nickname}${f.organizer ? '   <- organizer' : ''}`,
    )
    .join('\n');
  return [
    result.created
      ? '[demo] created the demo event (everyone has a profile, ready to draw)'
      : '[demo] the demo event already exists (use `npm run demo:fresh` to start over)',
    `[demo] invite code ${result.inviteCode}, budget ₹${DEMO_BUDGET_INR}`,
    rows,
    '[demo] Log in on the test page with any of these emails. The login code is printed in the API',
    '[demo] terminal as [DEV OTP]. Log in as riya@demo.test (organizer) and press Draw.',
    '[demo] Ops screen: log in as ops@local.test.',
  ].join('\n');
}

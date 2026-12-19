/**
 * Route registry for screens scheduled in later milestones. Each one renders
 * an honest "chapter in progress" page with working navigation, so no link on
 * the site is dead while the build progresses.
 */
export interface Chapter {
  title: string;
  eyebrow: string;
  description: string;
  milestone: number;
  includes: string[];
}

export const chapters: Record<string, Chapter> = {
  login: {
    eyebrow: 'Welcome back',
    title: 'Log in to your circle',
    description: 'Passwordless sign-in with an email code, set beside a warm 3D gift scene.',
    milestone: 3,
    includes: ['Email input', 'One-time code verification', 'Loading, error and success states', 'Mock authentication, ready for a backend'],
  },
  signup: {
    eyebrow: 'Start a tradition',
    title: 'Create your account',
    description: 'Tell us your name and email and you’re one code away from your first circle.',
    milestone: 3,
    includes: ['Name and email', 'One-time code verification', 'Split layout with 3D gift scene'],
  },
  dashboard: {
    eyebrow: 'Overview',
    title: 'Your Christmas dashboard',
    description: 'Active circles, deadlines, matching status and a countdown to the big day.',
    milestone: 3,
    includes: ['Sidebar navigation', 'Active events & deadlines', 'Matching and gift status', 'Recent activity & countdown'],
  },
  createEvent: {
    eyebrow: 'New circle',
    title: 'Create an event',
    description: 'A four-step flow: details, house rules, invitations and a final review.',
    milestone: 3,
    includes: ['Event details & budget', 'Exclusions and deadlines', 'Invitation link', 'Review & confirm'],
  },
  lobby: {
    eyebrow: 'Event lobby',
    title: 'The Winter Cabin Crew',
    description: 'Participants, invitation link, preference progress and an activity feed.',
    milestone: 3,
    includes: ['Participant list', 'Christmas-themed progress', 'Activity feed'],
  },
  preferences: {
    eyebrow: 'Preferences',
    title: 'Tell your Santa what you love',
    description: 'Favourite and least-favourite categories, hobbies, colours and notes.',
    milestone: 3,
    includes: ['Category picks', 'Hobbies & interests', 'Favourite colours', 'Personal notes'],
  },
  wishlist: {
    eyebrow: 'Wishlist',
    title: 'Your wishlist',
    description: 'Cards with images, prices, links and a priority for each wish.',
    milestone: 3,
    includes: ['Wishlist cards', 'Priority indicators', 'Product links'],
  },
  assignment: {
    eyebrow: 'Secret assignment',
    title: 'Your Christmas mission begins!',
    description: 'A gift box reveal that opens in a shower of gold to show your recipient.',
    milestone: 4,
    includes: ['3D gift reveal', 'Recipient wishlist & preferences', 'Budget reminder'],
  },
  chat: {
    eyebrow: 'The Secret Tree',
    title: 'Anonymous Christmas chat',
    description: 'Every message hangs as an ornament on a living 3D tree.',
    milestone: 4,
    includes: ['Five ornament message types', 'Emoji, stickers & quick replies', 'Anonymous sender names'],
  },
  gifts: {
    eyebrow: 'Gift discovery',
    title: 'Find the perfect gift',
    description: 'Browse within budget, use wishlist suggestions and confirm your choice.',
    milestone: 4,
    includes: ['Product cards & filters', 'Wishlist recommendations', 'Gift confirmation'],
  },
  delivery: {
    eyebrow: 'Santa’s delivery',
    title: 'A little magic is on its way',
    description: 'The full-screen, one-minute delivery film from workshop to doorstep.',
    milestone: 5,
    includes: ['Six cinematic scenes', 'Skip, replay & mute', 'Reduced-motion version'],
  },
  settings: {
    eyebrow: 'Settings',
    title: 'Settings',
    description: 'Profile, notifications and motion preferences.',
    milestone: 3,
    includes: ['Profile', 'Notifications', 'Motion & sound preferences'],
  },
};

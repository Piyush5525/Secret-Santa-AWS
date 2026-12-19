import type { Context } from '../context';

const HOUR = 60 * 60_000;

/**
 * A random wait until the next playful teaser mail. Real mode: 3 to 30 hours (so it lands on a
 * random day and time). Demo mode: 20 to 60 seconds, so it can be watched while an order moves.
 */
export function nextTeaseDelayMs(ctx: Context): number {
  const r = Math.random();
  return ctx.config.fulfilmentSpeed === 'demo' ? 20_000 + r * 40_000 : 3 * HOUR + r * 27 * HOUR;
}

export function nextTeaseAt(ctx: Context): string {
  return new Date(ctx.now().getTime() + nextTeaseDelayMs(ctx)).toISOString();
}

/** At most this many teasers per order, so nobody is nagged forever. */
export const MAX_TEASES = 8;

interface Tease {
  subject: string;
  lines: string[];
}

/**
 * Spicy, tangy and playful, and never specific: no names, no product, no hint of who the Santa is.
 */
export const TEASES: Tease[] = [
  { subject: 'Psst… somebody is up to something 😏', lines: ['A certain someone has been plotting. Your gift is out there and it knows your name.', 'No, we will not tell you who. Yes, we are enjoying this.'] },
  { subject: 'Your Secret Santa says: guess who? 🎅', lines: ['Somebody in your circle has been very busy and very smug about it.', 'Keep guessing. You will be wrong. It is adorable.'] },
  { subject: 'Is that a parcel, or are we just excited? 📦', lines: ['Something is on its way to you, wrapped in secrets and mild chaos.', 'Stalk the doorbell. It builds character.'] },
  { subject: 'The elves are gossiping about you 🧝', lines: ['Word on the street: your gift is spicier than a tangy chaat.', 'We would say more, but we are sworn to secrecy and snacks.'] },
  { subject: 'Plot twist: you are on the nice list 🔥', lines: ['Your Santa made choices. Bold ones. Possibly good ones.', 'Be patient. Good gifts, like good tea, take time to arrive.'] },
  { subject: 'Knock knock. Not yet. 🚪', lines: ['Your gift is still on the move and your Santa is very pleased with themselves.', 'Check the Chats tab if you want to poke them. Gently.'] },
  { subject: 'Rumour has it a gift is heading your way 🎁', lines: ['We cannot confirm, we cannot deny, we can only grin like the Grinch after a good meal.', 'Stay curious, stay hydrated.'] },
  { subject: 'Your Santa just laughed at their own plan 😈', lines: ['Not a villain laugh. More of a "this is going to be so good" laugh.', 'The parcel is closer than you think. Maybe.'] },
];

export function pickTease(): Tease {
  return TEASES[Math.floor(Math.random() * TEASES.length)]!;
}

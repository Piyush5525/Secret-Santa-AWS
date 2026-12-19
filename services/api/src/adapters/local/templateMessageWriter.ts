import type { Random } from '@sss/shared';
import type { MessageContext, MessageKind, MessageWriter } from '../../ports/messageWriter';

/** A plain sentence, or one that fills in a value (the countdown). */
type Template = string | ((daysPhrase: string) => string);

/** Every message is at most this many words. */
export const MAX_WORDS = 25;

/**
 * Festive templates, at least five variants for each of the seven main kinds. They are written
 * without names, cities or product names, and the writer is never given any, so a message can
 * never leak who is who. The fixed-wording kinds at the bottom have exactly the text the product
 * promises ("Your gift is being re-sent." and so on).
 */
export const TEMPLATES: Record<Exclude<MessageKind, 'COUNTDOWN'>, string[]> & {
  COUNTDOWN: Template[];
} = {
  PROFILE_REMINDER: [
    'Your Secret Santa profile is waiting! Add your tastes so your Santa can shop with confidence.',
    'Psst... the elves need your profile. Add your address and favourite things before the draw!',
    "Santa's list is almost ready, but your profile is missing. Finish it so your gift finds you!",
    'Jingle bells! Complete your profile so your Santa knows exactly what makes you smile.',
    "Don't let your gift get lost in the snow. Complete your profile before the draw!",
    'Tick tock, North Pole style: finish your profile so the draw can happen on time.',
  ],
  MATCH_READY: [
    'The draw is done! Your Secret Santa match is ready. Open the app to meet them.',
    'Ho ho ho! Your match is ready. Time to find out who you are gifting.',
    'The sleigh has landed and your match is ready. Peek at their tastes and start planning!',
    'Surprise! The names are drawn and your match is waiting. Happy gifting!',
    'Snow day! Your Secret Santa match is ready. Go and see what they love.',
    'Magic happened at the North Pole: your match is ready. Open the app to begin.',
  ],
  ORDER_REMINDER: [
    'Your receiver is hoping for a gift! Pick something from the list before the order-by date.',
    'The elves are waiting on your order. Choose a gift soon so it arrives by gift day!',
    'Gentle nudge from Santa: your gift is not ordered yet. Browse the ideas and pick a winner.',
    'Time flies like reindeer! Order your gift now so it reaches your receiver in time.',
    "A wrapped surprise starts with one tap. Pick your gift today and make someone's holiday.",
    'Do not let the order-by date sneak up on you. Choose your gift and let the elves do the rest!',
  ],
  GIFT_ON_ITS_WAY: [
    'A gift is on its way to you! Keep an eye out for something special.',
    'Good news: a surprise is on its way to you from your Secret Santa.',
    'Ho ho ho! A gift is on its way to you. Who could it be?',
    'The elves have been busy. A present is on its way to you right now!',
    'Your Secret Santa has sent something wonderful, and it is on its way to you.',
    'Bells are ringing: your gift is on its way. Shh, no peeking at the sender!',
  ],
  GIFT_ARRIVED: [
    'Your gift has arrived! Open it, smile, and send a thank-you sticker to your Santa.',
    'Ding dong! A present has arrived for you. Thank your Secret Santa with a sticker.',
    "It's here! Your Secret Santa gift has arrived. Unwrap the joy!",
    'The sleigh made it! Your gift has arrived. Do not forget to say thank you.',
    'Surprise delivered! Your gift has arrived. Send a thank-you to your mystery Santa.',
    "Santa's special delivery has arrived. Open it and spread the cheer!",
  ],
  COUNTDOWN: [
    (d) => `Only ${d} until gift day! The countdown to cheer has begun.`,
    (d) => `${d} until gift day. Is your gift sorted?`,
    (d) => `Tick tock! ${d} to go before the big gift day. Get ready to celebrate.`,
    (d) => `Gift day is ${d} away. Snowflakes are falling and excitement is rising!`,
    (d) => `${d} left until the Secret Santa magic happens. Are you ready?`,
    (d) => `Countdown alert: ${d} until gift day. Jingle all the way!`,
  ],
  MATCH_CHANGED: [
    'Your match has changed. Open the app to see who you are gifting now.',
    'Plot twist! Your Secret Santa match has changed. Take a peek at your new receiver.',
    'The elves reshuffled the list: your match has changed. Check the app for details.',
    'Fresh snow, fresh match! You have someone new to gift. Open the app to meet them.',
    'Heads up from the North Pole: your match has changed. Time to plan a new surprise!',
    'A little sleigh swap happened and your match has changed. See who you are gifting now.',
  ],
  // Fixed wording:
  GIVER_FREED: ['Your match left the event, no gift needed from you.'],
  GIFT_RESENT: ['Your gift is being re-sent.'],
  ORDER_PACKED: ['Your gift has been packed with love.'],
  ORDER_SHIPPED: ['Your gift is on its way to your receiver.'],
  ORDER_DELIVERED: ['Your gift was delivered. Shh, it is still a secret!'],
  GIFT_SHIPPED: ['Your gift has left the workshop and is heading your way.'],
  GIFT_REACTION: [
    'Your receiver just unboxed your gift and sent a reaction! Open the app to see it.',
    'Ho ho ho! Your gift got a reaction. Peek at your match to see how it landed.',
    'The verdict is in: your receiver reacted to your gift. Go take a look!',
    'Mission accomplished, Santa! Your gift was unboxed and got a reaction.',
    'Psst, Santa! Someone loved unwrapping your surprise. Check their reaction in the app.',
  ],
  CHAT_FROM_SANTA: [
    'Your Secret Santa just sent you a message. Peek in Chats!',
    'Ding! A message from your mystery Santa is waiting in Chats.',
    'Psst… your Santa dropped you a line. Go see it!',
  ],
  CHAT_FROM_RECEIVER: [
    'Your receiver just replied! Open Chats to see it.',
    'Ding! Your receiver sent you something in Chats.',
    'Psst… your receiver reacted. Take a look!',
  ],
  GIFT_REVIEW: [
    'Your receiver left a review of your gift! Open the app to read it.',
    'Ho ho ho! Your gift got a star rating. Peek at your match to see it.',
    'The reviews are in, Santa! See what your receiver wrote about your gift.',
  ],
};

/** Variants for the day gift day arrives (the countdown phrase makes no sense for 0 days). */
export const GIFT_DAY_TODAY: string[] = [
  "It's gift day! Open the app and enjoy the Secret Santa magic.",
  'Gift day is here! Jingle all the way and spread some cheer.',
  'Today is the big day. Happy Secret Santa gift day!',
  'Gift day has arrived! May your day be merry and bright.',
  'Ho ho ho! It is gift day. Time to celebrate!',
];

const daysPhrase = (n: number | undefined): string =>
  n === undefined ? 'a few days' : n === 1 ? '1 day' : `${n} days`;

/** Picks a variant at random and fills in the countdown if needed. */
export class TemplateMessageWriter implements MessageWriter {
  constructor(private readonly random: Random = Math.random) {}

  async write(kind: MessageKind, context: MessageContext = {}): Promise<string> {
    if (kind === 'COUNTDOWN' && context.daysLeft !== undefined && context.daysLeft <= 0) {
      return this.pick(GIFT_DAY_TODAY);
    }
    const variant = this.pick<Template>(TEMPLATES[kind]);
    return typeof variant === 'function' ? variant(daysPhrase(context.daysLeft)) : variant;
  }

  private pick<T>(items: readonly T[]): T {
    return items[Math.min(items.length - 1, Math.floor(this.random() * items.length))]!;
  }
}

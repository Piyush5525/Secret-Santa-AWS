/**
 * Chat is built from fixed pieces, like Among Us quick-chat:
 *  - the Santa taps a quick chat (grouped lines such as "Guess who I am") or types a short custom line;
 *  - the receiver can only send a sticker, an emoji, or react to one of the Santa's messages.
 * A message can only reference ids from this file (or, for custom text, pass validateCustomText),
 * so nobody can give themselves away.
 */

export interface QuickChat {
  id: string;
  label: string;
}

export interface QuickChatGroup {
  id: string;
  label: string;
  emoji: string;
  chats: QuickChat[];
}

function group(id: string, label: string, emoji: string, lines: string[]): QuickChatGroup {
  return {
    id,
    label,
    emoji,
    chats: lines.map((line) => ({
      id: `${id}:${line
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '')}`,
      label: line,
    })),
  };
}

export const QUICK_CHAT_GROUPS: QuickChatGroup[] = [
  group('ask', 'Ask me', '❓', [
    'What is your favourite colour?',
    'Which snack do you love most?',
    'What hobby are you into?',
    'Useful or fun: which do you prefer?',
    'Anything you really want right now?',
    'What helps you relax?',
  ]),
  group('hint', 'Hints', '🔎', [
    'It fits in a bag',
    'You will use it every week',
    'It will make you smile',
    'Think cosy',
    'Think techy',
    'Think sweet',
  ]),
  group('tease', 'Tease', '😏', [
    'Guess who I am',
    'I know your secrets',
    'I am watching the postman',
    'You are not ready for this',
    'Ho ho ho, be nice!',
  ]),
  group('cheer', 'Cheer', '🎄', [
    'Hope your day is great!',
    'Keep an eye out for a parcel',
    'Almost there!',
    'Merry Christmas!',
  ]),
];

export const QUICK_CHATS: QuickChat[] = QUICK_CHAT_GROUPS.flatMap((g) => g.chats);

export function findQuickChat(id: string): QuickChat | undefined {
  return QUICK_CHATS.find((c) => c.id === id);
}

export function isQuickChatId(id: string): boolean {
  return findQuickChat(id) !== undefined;
}

/** Emojis the receiver can send, or use to react to one of the Santa's messages. */
export interface ChatEmoji {
  id: string;
  emoji: string;
  label: string;
}

export const CHAT_EMOJIS: ChatEmoji[] = [
  { id: 'heart', emoji: '❤️', label: 'Heart' },
  { id: 'joy', emoji: '😂', label: 'Laughing' },
  { id: 'heart-eyes', emoji: '😍', label: 'Heart eyes' },
  { id: 'party', emoji: '🎉', label: 'Party' },
  { id: 'thumbs-up', emoji: '👍', label: 'Thumbs up' },
  { id: 'fire', emoji: '🔥', label: 'Fire' },
  { id: 'partying', emoji: '🥳', label: 'Celebrating' },
  { id: 'santa', emoji: '🎅', label: 'Santa' },
  { id: 'gift', emoji: '🎁', label: 'Gift' },
  { id: 'star', emoji: '⭐', label: 'Star' },
  { id: 'pray', emoji: '🙏', label: 'Please' },
  { id: 'yum', emoji: '😋', label: 'Yum' },
];

export function isEmojiId(id: string): boolean {
  return CHAT_EMOJIS.some((e) => e.id === id);
}

/** A Santa's own short line. Plain words only: no links, addresses or phone numbers. */
export const CUSTOM_TEXT_MAX = 100;

export function validateCustomText(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const t = value.replace(/\s+/g, ' ').trim();
  // eslint-disable-next-line no-control-regex
  if (t.length < 1 || t.length > CUSTOM_TEXT_MAX || /[\u0000-\u001f]/.test(t)) return null;
  if (/(https?:|www\.|\.(com|in|org|net|co)\b|@)/i.test(t)) return null;
  if (/\d[\d\s-]{7,}\d/.test(t)) return null; // phone-number-like
  return t;
}

export interface Sticker {
  id: string;
  label: string;
}

export const STICKERS: Sticker[] = [
  { id: 'santa-wave', label: 'Santa waving' },
  { id: 'gift-box', label: 'Gift box' },
  { id: 'snowman', label: 'Snowman' },
  { id: 'xmas-tree', label: 'Christmas tree' },
  { id: 'thank-you-santa', label: 'Thank you, Santa!' },
  { id: 'hot-cocoa', label: 'Hot cocoa' },
  { id: 'reindeer', label: 'Reindeer' },
  { id: 'star', label: 'Star' },
  { id: 'bells', label: 'Jingle bells' },
  { id: 'cookie', label: 'Cookie' },
  { id: 'party', label: 'Party popper' },
  { id: 'heart', label: 'Heart' },
];

/**
 * Event-thread cheers. They travel in the `stickerId` field (so a message keeps exactly the
 * three allowed shapes) but are only accepted in the EVENT thread.
 *
 * Only "Can't wait!" exists. There is deliberately NO "Order placed!" or "Gift arrived!" cheer:
 * a Santa posting one under their nickname would let their receiver match it, by timing, to the
 * "your gift is on its way" notice and so discover who their Santa is.
 */
export const EVENT_CHEERS: Sticker[] = [{ id: 'cheer-cant-wait', label: "Can't wait!" }];

export const THANK_YOU_STICKER_ID = 'thank-you-santa';

export function isStickerId(id: string): boolean {
  return STICKERS.some((s) => s.id === id);
}

export function isEventCheerId(id: string): boolean {
  return EVENT_CHEERS.some((s) => s.id === id);
}

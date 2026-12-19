import { formatDay, inr } from '../../utils/dates';

export interface InviteDetails {
  eventName: string;
  link: string;
  code: string;
  budgetInr?: number;
  giftDay?: string;
  /** Optional personal line from the organizer, shown first (e.g. "Hey fam!"). */
  note?: string;
}

export type InviteTone = 'classic' | 'hype' | 'mystery';

export const INVITE_TONES: { id: InviteTone; label: string; emoji: string; blurb: string }[] = [
  { id: 'classic', label: 'Classic & cosy', emoji: '🎄', blurb: 'Warm, like a card on the mantelpiece' },
  { id: 'hype', label: 'Fun & hype', emoji: '🎉', blurb: 'Loud, excited, group-chat energy' },
  { id: 'mystery', label: 'Mysterious', emoji: '🤫', blurb: 'Whispers, secrets and a sealed envelope' },
];

/** Longest personal note we add, so the message stays short enough to read in a chat. */
export const NOTE_MAX = 120;

const facts = ({ budgetInr, giftDay }: InviteDetails, budgetIcon: string, dayIcon: string) =>
  [
    budgetInr ? `${budgetIcon} Budget: *up to ${inr(budgetInr)}*` : null,
    giftDay ? `${dayIcon} Gift day: *${formatDay(giftDay, true)}*` : null,
  ].filter((l): l is string => !!l);

/**
 * The invite as a WhatsApp message, in one of three tones. Uses WhatsApp's own formatting
 * (*bold*, _italic_) so it reads like a card in the chat. The first line is what shows in
 * notifications and chat previews, so each tone opens with its hook.
 */
export function whatsappInviteText(d: InviteDetails, tone: InviteTone = 'classic'): string {
  const name = d.eventName.trim();
  const note = d.note?.trim().slice(0, NOTE_MAX);
  const lines: string[] = [];
  if (note) lines.push(note, ``);

  if (tone === 'hype') {
    lines.push(
      `🎉🎁 *SECRET SANTA IS ON!* 🎁🎉`,
      ``,
      `🔥 *${name}* 🔥`,
      ``,
      ...facts(d, '💸', '🗓️'),
      ``,
      `Wishlist ➜ secret match ➜ pick a gift ➜ BIG reveal 🤯`,
      `Nobody knows who's who till the very end!`,
      ``,
      `👇 *Tap to join right now* 👇`,
      d.link,
      `🔑 Code: *${d.code}*`,
      ``,
      `_Don't be the last one in_ 😜🎅`,
    );
  } else if (tone === 'mystery') {
    lines.push(
      `🤫 *Psst… you've been chosen.*`,
      ``,
      `A secret circle called *${name}* is gathering. 🕯️`,
      ...(facts(d, '💰', '📅').length ? [``, ...facts(d, '💰', '📅')] : []),
      ``,
      `Someone will give you a gift. You'll give one to someone else.`,
      `_Nobody will know who… until the reveal._ 🎭`,
      ``,
      `🗝️ *Enter the circle:* ${d.link}`,
      `🔐 Secret code: *${d.code}*`,
      ``,
      `_Tell no one._ 🎅`,
    );
  } else {
    lines.push(
      `🎄 *You're invited to a Secret Santa!* 🎁`,
      ``,
      `✨ *${name}* ✨`,
      ...(facts(d, '💰', '📅').length ? [``, ...facts(d, '💰', '📅')] : []),
      ``,
      `🤫 Fill in your wishlist, get your secret match and pick a gift, all without anyone finding out who's whose Santa.`,
      ``,
      `👉 *Join here:* ${d.link}`,
      `🔑 Room code: *${d.code}*`,
    );
  }

  lines.push(``, `_Secret Santa, Sorted · a little mystery, a lot of Christmas magic_ ✨`);
  return lines.join('\n');
}

export const isMobileDevice = () =>
  typeof navigator !== 'undefined' && /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);

/**
 * Where "send" goes. On phones wa.me hands the text to the app correctly. On computers it goes
 * through WhatsApp's api.whatsapp.com page, which breaks emoji into "�", so we skip it: open the
 * desktop app directly (whatsapp://) or WhatsApp Web.
 */
export function whatsappUrl(text: string, target: 'auto' | 'app' | 'web' = 'auto'): string {
  const t = encodeURIComponent(text);
  if (target === 'web') return `https://web.whatsapp.com/send?text=${t}`;
  if (target === 'app') return `whatsapp://send?text=${t}`;
  return isMobileDevice() ? `https://wa.me/?text=${t}` : `whatsapp://send?text=${t}`;
}

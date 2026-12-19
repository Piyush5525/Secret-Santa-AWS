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

export type InviteTone = 'festive' | 'classic' | 'hype' | 'mystery';

export const INVITE_TONES: { id: InviteTone; label: string; emoji: string; blurb: string }[] = [
  { id: 'festive', label: 'Festive & magical', emoji: '🎅🏻', blurb: 'The full Christmas announcement, with every detail' },
  { id: 'classic', label: 'Classic & cosy', emoji: '🎄', blurb: 'Warm, like a card on the mantelpiece' },
  { id: 'hype', label: 'Fun & hype', emoji: '🎉', blurb: 'Loud, excited, group-chat energy' },
  { id: 'mystery', label: 'Mysterious', emoji: '🤫', blurb: 'Whispers, secrets and a sealed envelope' },
];

/** "Friday, 25th December 2026" */
function longDay(day: string): string {
  const d = new Date(`${day}T00:00:00`);
  if (Number.isNaN(d.getTime())) return formatDay(day, true);
  const n = d.getDate();
  const suffix = n % 10 === 1 && n !== 11 ? 'st' : n % 10 === 2 && n !== 12 ? 'nd' : n % 10 === 3 && n !== 13 ? 'rd' : 'th';
  const weekday = d.toLocaleDateString('en-GB', { weekday: 'long' });
  const month = d.toLocaleDateString('en-GB', { month: 'long' });
  return `${weekday}, ${n}${suffix} ${month} ${d.getFullYear()}`;
}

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
export function whatsappInviteText(d: InviteDetails, tone: InviteTone = 'festive'): string {
  const name = d.eventName.trim();
  const note = d.note?.trim().slice(0, NOTE_MAX);
  const lines: string[] = [];
  if (note) lines.push(note, ``);

  if (tone === 'festive') {
    const year = d.giftDay ? d.giftDay.slice(0, 4) : String(new Date().getFullYear());
    lines.push(
      `🎅🏻🎄 *HO HO HO! SOMETHING MAGICAL IS COMING!* 🎄🎅🏻`,
      `✨🎁 *SECRET SANTA ${year} IS HERE!* 🎁✨`,
      ``,
      `Get ready for a little mystery, lots of surprises and some Christmas magic! ❤️`,
      `Imagine receiving a surprise gift from someone who knows exactly what might make you smile! 👀🎀`,
      ``,
      `🎄 *HERE'S HOW IT WORKS:*`,
      ...(name ? [`🎉 Circle: *${name}*`] : []),
      ...(d.budgetInr ? [`💰 Gift Budget: *Up to ${inr(d.budgetInr)}*`] : []),
      ...(d.giftDay ? [`📅 Gift Exchange Day: *${longDay(d.giftDay)}*`] : []),
      `🎁 Your Mission: Pick a thoughtful gift for your secret match!`,
      `🤫 The Mystery: Nobody knows who's gifting whom until the big reveal!`,
      ``,
      `✨ *HOW TO JOIN?*`,
      `1. Fill in your wishlist.`,
      `2. Get your Secret Santa match.`,
      `3. Pick a gift they'll absolutely love.`,
      `4. Keep your identity a *SECRET!* 🤭`,
      ``,
      `🔗 *JOIN THE CHRISTMAS FUN HERE:*`,
      d.link,
      `🔑 *ROOM CODE:* \`${d.code}\``,
      ``,
      `🎅🏻 Don't be the one missing out on the Christmas excitement!`,
      `_One mystery. One surprise. One unforgettable Christmas!_ ❤️🎄`,
      ``,
      `_Secret Santa, Sorted — A little mystery, a lot of Christmas magic._ ✨`,
    );
    return lines.join('\n');
  }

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

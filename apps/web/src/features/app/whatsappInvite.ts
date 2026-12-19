import { formatDay, inr } from '../../utils/dates';

export interface InviteDetails {
  eventName: string;
  link: string;
  code: string;
  budgetInr?: number;
  giftDay?: string;
}

/**
 * The invite as a WhatsApp message. Uses WhatsApp's own formatting (*bold*, _italic_) so it reads
 * like a card in the chat, not a bare link.
 */
export function whatsappInviteText({ eventName, link, code, budgetInr, giftDay }: InviteDetails): string {
  const facts = [
    budgetInr ? `💰 Budget: *up to ${inr(budgetInr)}*` : null,
    giftDay ? `📅 Gift day: *${formatDay(giftDay, true)}*` : null,
  ].filter(Boolean);

  return [
    `🎄 *You're invited to a Secret Santa!* 🎁`,
    ``,
    `✨ *${eventName.trim()}* ✨`,
    ...(facts.length ? [``, ...facts] : []),
    ``,
    `🤫 Fill in your wishlist, get your secret match and pick a gift, all without anyone finding out who's whose Santa.`,
    ``,
    `👉 *Join here:* ${link}`,
    `🔑 Room code: *${code}*`,
    ``,
    `_Secret Santa, Sorted: a little mystery, a lot of Christmas magic_ 🎅`,
  ].join('\n');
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

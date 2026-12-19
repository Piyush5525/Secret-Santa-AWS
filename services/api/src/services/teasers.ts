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

const esc = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/**
 * The teaser as a Christmas-card style HTML email (tables and inline styles only, so it renders
 * in Gmail, Outlook and phones). Nothing here names the Santa or the gift.
 */
export function teaseHtml(t: Tease, appUrl: string): string {
  const paras = t.lines
    .map((l) => `<p style="margin:0 0 14px;font-size:16px;line-height:1.55;color:#3b2a1e;">${esc(l)}</p>`)
    .join('');
  return `<!doctype html><html><body style="margin:0;padding:0;background:#0f2a20;">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#0f2a20;padding:24px 12px;">
<tr><td align="center">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:520px;background:#fffaf0;border-radius:20px;overflow:hidden;border:2px solid #cba66b;">
<tr><td style="background:#b3261e;padding:0;height:10px;line-height:10px;font-size:0;">&nbsp;</td></tr>
<tr><td align="center" style="background:#14382b;padding:26px 20px 18px;">
<div style="font-size:30px;letter-spacing:6px;">❄️ 🎄 ❄️</div>
<div style="font-family:Georgia,'Times New Roman',serif;font-size:26px;color:#f4e3b8;margin-top:8px;">Secret Santa, <i>Sorted</i></div>
<div style="font-family:Arial,sans-serif;font-size:12px;letter-spacing:3px;color:#cba66b;margin-top:6px;">A LITTLE NOTE FROM THE NORTH POLE</div>
</td></tr>
<tr><td style="padding:28px 26px 8px;font-family:Arial,Helvetica,sans-serif;">
<h1 style="margin:0 0 16px;font-family:Georgia,'Times New Roman',serif;font-size:24px;line-height:1.3;color:#b3261e;">${esc(t.subject)}</h1>
${paras}
</td></tr>
<tr><td align="center" style="padding:6px 26px 26px;">
<a href="${esc(appUrl)}" style="display:inline-block;background:#b3261e;color:#fffaf0;text-decoration:none;font-family:Arial,sans-serif;font-weight:bold;font-size:15px;padding:13px 28px;border-radius:999px;border-bottom:3px solid #7d1913;">🎁 Peek at the app</a>
</td></tr>
<tr><td align="center" style="background:#f4ead2;padding:16px 20px;font-family:Arial,sans-serif;font-size:12px;line-height:1.5;color:#7a6a55;">
🎅 Ho ho ho! You'll stop getting these the moment your parcel arrives.<br>Made with cookies, chaos and a sprinkle of snow.
</td></tr>
<tr><td style="background:#b3261e;padding:0;height:10px;line-height:10px;font-size:0;">&nbsp;</td></tr>
</table>
</td></tr></table></body></html>`;
}

import type { Category, Product } from '@sss/shared';

/** Background colour and a simple icon shape per category. No outside images are ever used. */
const STYLE: Record<Category, { bg: string; fg: string; icon: string }> = {
  Books: {
    bg: '#fde8d7',
    fg: '#a14a1a',
    icon: '<rect x="165" y="60" width="70" height="90" rx="6"/><rect x="175" y="72" width="50" height="8" fill="#fde8d7"/><rect x="175" y="88" width="35" height="6" fill="#fde8d7"/>',
  },
  'Tech gadgets': {
    bg: '#dbeafe',
    fg: '#1e4fa3',
    icon: '<rect x="150" y="75" width="100" height="65" rx="8"/><rect x="185" y="140" width="30" height="10"/><rect x="170" y="150" width="60" height="6" rx="3"/>',
  },
  Fashion: {
    bg: '#fce7f3',
    fg: '#a21d62',
    icon: '<polygon points="200,60 235,80 225,100 215,95 215,150 185,150 185,95 175,100 165,80"/>',
  },
  'Beauty and skincare': {
    bg: '#fae8ff',
    fg: '#8a2fa8',
    icon: '<rect x="185" y="95" width="30" height="55" rx="6"/><rect x="190" y="70" width="20" height="25" rx="4"/>',
  },
  'Home decor': {
    bg: '#fef3c7',
    fg: '#a16207',
    icon: '<path d="M170 150 Q165 100 200 90 Q235 100 230 150 Z"/><rect x="190" y="70" width="20" height="22" rx="4"/>',
  },
  Stationery: {
    bg: '#e0f2fe',
    fg: '#0b6a96',
    icon: '<polygon points="165,150 175,115 225,65 240,80 190,130"/><polygon points="165,150 175,115 190,130"/>',
  },
  'Food and chocolates': {
    bg: '#ede0d4',
    fg: '#6b3f1d',
    icon: '<rect x="160" y="75" width="80" height="65" rx="6"/><line x1="200" y1="75" x2="200" y2="140" stroke="#ede0d4" stroke-width="4"/><line x1="160" y1="108" x2="240" y2="108" stroke="#ede0d4" stroke-width="4"/>',
  },
  Fitness: {
    bg: '#dcfce7',
    fg: '#15803d',
    icon: '<rect x="150" y="95" width="100" height="14" rx="4"/><rect x="150" y="75" width="14" height="54" rx="4"/><rect x="236" y="75" width="14" height="54" rx="4"/>',
  },
  Music: {
    bg: '#ede9fe',
    fg: '#5b34c9',
    icon: '<circle cx="180" cy="135" r="16"/><rect x="194" y="70" width="8" height="66"/><polygon points="202,70 235,82 235,100 202,90"/>',
  },
  Games: {
    bg: '#ffe4e6',
    fg: '#be123c',
    icon: '<rect x="160" y="75" width="80" height="80" rx="12"/><circle cx="182" cy="97" r="6" fill="#ffe4e6"/><circle cx="218" cy="97" r="6" fill="#ffe4e6"/><circle cx="200" cy="115" r="6" fill="#ffe4e6"/><circle cx="182" cy="133" r="6" fill="#ffe4e6"/><circle cx="218" cy="133" r="6" fill="#ffe4e6"/>',
  },
  Plants: {
    bg: '#d9f5e3',
    fg: '#166534',
    icon: '<path d="M200 130 Q170 120 175 85 Q205 90 200 130 Z"/><path d="M200 130 Q230 115 228 80 Q198 88 200 130 Z"/><path d="M175 135 L225 135 L215 158 L185 158 Z"/>',
  },
  Handmade: {
    bg: '#fff1d6',
    fg: '#b45309',
    icon: '<circle cx="200" cy="105" r="42"/><circle cx="200" cy="105" r="26" fill="#fff1d6"/><circle cx="200" cy="105" r="10"/>',
  },
};

const escapeXml = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** Splits a title into at most 2 lines of roughly 24 characters. */
function wrapTitle(title: string): string[] {
  const words = title.split(' ');
  const lines: string[] = [''];
  for (const w of words) {
    const last = lines[lines.length - 1]!;
    if ((last + ' ' + w).trim().length > 24 && lines.length < 2) lines.push(w);
    else lines[lines.length - 1] = (last + ' ' + w).trim();
  }
  return lines;
}

/** A small coloured card with an icon, the product title and its price. */
export function productSvg(p: Product): string {
  const style = STYLE[p.category];
  const lines = wrapTitle(p.title);
  const text = lines
    .map(
      (line, i) =>
        `<text x="200" y="${195 + i * 22}" text-anchor="middle" font-family="Arial, sans-serif" font-size="18" font-weight="bold" fill="${style.fg}">${escapeXml(line)}</text>`,
    )
    .join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="300" viewBox="0 0 400 300" role="img" aria-label="${escapeXml(p.title)}">
<rect width="400" height="300" rx="18" fill="${style.bg}"/>
<g fill="${style.fg}">${style.icon}</g>
${text}
<text x="200" y="272" text-anchor="middle" font-family="Arial, sans-serif" font-size="16" fill="${style.fg}">₹${p.priceInr}</text>
</svg>
`;
}

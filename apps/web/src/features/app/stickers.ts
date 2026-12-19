/** How each predefined sticker id looks. Ids and labels come from GET /constants; this only adds art. */
const ART: Record<string, string> = {
  'santa-wave': '🎅',
  'gift-box': '🎁',
  snowman: '⛄',
  'xmas-tree': '🎄',
  'thank-you-santa': '💌',
  'hot-cocoa': '☕',
  reindeer: '🦌',
  star: '⭐',
  bells: '🔔',
  cookie: '🍪',
  party: '🎉',
  heart: '❤️',
  'cheer-cant-wait': '✨',
};

export const stickerArt = (id: string) => ART[id] ?? '🎄';

/**
 * Unboxing reactions: after a gift is DELIVERED, the receiver taps one of these and their Santa
 * sees it. Like chat, it is a fixed list (no free text), so nothing personal can be typed in.
 */
export interface Reaction {
  id: string;
  label: string;
  emoji: string;
}

export const REACTIONS: Reaction[] = [
  { id: 'loved-it', label: 'Loved it!', emoji: '😍' },
  { id: 'so-me', label: 'This is so me!', emoji: '🤩' },
  { id: 'thoughtful', label: 'So thoughtful', emoji: '🥹' },
  { id: 'made-my-day', label: 'Made my day', emoji: '🌟' },
  { id: 'made-me-laugh', label: 'Made me laugh', emoji: '😂' },
  { id: 'cozy-vibes', label: 'Cozy vibes', emoji: '☕' },
  { id: 'using-it-now', label: 'Using it already!', emoji: '🎉' },
  { id: 'big-hug', label: 'Big hug, Santa!', emoji: '🤗' },
];

export function isReactionId(id: string): boolean {
  return REACTIONS.some((r) => r.id === id);
}

export function findReaction(id: string): Reaction | undefined {
  return REACTIONS.find((r) => r.id === id);
}

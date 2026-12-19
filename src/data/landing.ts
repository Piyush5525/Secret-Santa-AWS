/**
 * MOCK DATA — illustrative content for the public landing page only.
 * No real participants, products or messages. Replace with API data later.
 */
import type { OrnamentKind } from '../three/types';

export interface WishlistPreview {
  id: string;
  name: string;
  price: number;
  owner: string;
  priority: 'Dream gift' | 'Would love' | 'Nice to have';
  tone: 'red' | 'green' | 'gold' | 'cream';
  icon: 'coffee' | 'book' | 'headphones' | 'flower' | 'camera' | 'shirt';
  note: string;
}

export const currency = '₹';

export const wishlistPreviews: WishlistPreview[] = [
  { id: 'w1', name: 'Hand-thrown ceramic mug set', price: 1450, owner: 'Snowflake 07', priority: 'Would love', tone: 'cream', icon: 'coffee', note: 'Slow Sunday mornings, always with a second cup.' },
  { id: 'w2', name: 'Cloth-bound poetry collection', price: 899, owner: 'Jolly Elf', priority: 'Dream gift', tone: 'red', icon: 'book', note: 'Reads a poem a night, likes the old-fashioned kind.' },
  { id: 'w3', name: 'Wireless studio headphones', price: 2999, owner: 'Mystery Reindeer', priority: 'Dream gift', tone: 'green', icon: 'headphones', note: 'Long commute, longer playlists.' },
  { id: 'w4', name: 'Dried-flower wreath kit', price: 1200, owner: 'Snowflake 07', priority: 'Nice to have', tone: 'gold', icon: 'flower', note: 'Loves a weekend craft project.' },
  { id: 'w5', name: 'Instant film camera', price: 2750, owner: 'Twinkle 12', priority: 'Would love', tone: 'red', icon: 'camera', note: 'Wants to keep this year’s memories on paper.' },
  { id: 'w6', name: 'Merino winter scarf', price: 1650, owner: 'Jolly Elf', priority: 'Nice to have', tone: 'green', icon: 'shirt', note: 'Always the coldest one in the room.' },
];

export interface TreeMessage {
  id: string;
  kind: OrnamentKind;
  sender: string;
  text: string;
  label: string;
  appearAt: number;
}

/** Each message matches an ornament id (m1…m6) in SecretTreeScene. */
export const treeMessages: TreeMessage[] = [
  { id: 'm1', kind: 'envelope', sender: 'Mystery Reindeer', label: 'Letter', text: 'I hear you have been very good this year. Is your favourite colour still forest green?', appearAt: 0.12 },
  { id: 'm2', kind: 'tag', sender: 'Snowflake 07', label: 'Hint', text: 'Quick question: tea or coffee person?', appearAt: 0.28 },
  { id: 'm3', kind: 'star', sender: 'Jolly Elf', label: 'Special', text: 'Your gift is wrapped. No peeking until the 25th!', appearAt: 0.44 },
  { id: 'm4', kind: 'bauble', sender: 'Mystery Reindeer', label: 'Message', text: 'Coffee, always. Thank you, whoever you are.', appearAt: 0.58 },
  { id: 'm5', kind: 'candy', sender: 'Twinkle 12', label: 'Reaction', text: '🎄✨ ho ho ho!', appearAt: 0.72 },
  { id: 'm6', kind: 'envelope', sender: 'Snowflake 07', label: 'Letter', text: 'Counting down the sleeps. This circle is the best part of December.', appearAt: 0.85 },
];

export const circleMembers = [
  { initials: 'AR', hue: '#B52F35' },
  { initials: 'MK', hue: '#CBA66B' },
  { initials: 'SJ', hue: '#2A4C3C' },
  { initials: 'PL', hue: '#7E1D23' },
  { initials: 'DV', hue: '#C29A5B' },
  { initials: 'NT', hue: '#3E6B55' },
  { initials: 'EH', hue: '#B52F35' },
  { initials: 'RB', hue: '#CBA66B' },
];

export const journeyStoryboard = [
  { id: 'workshop', title: 'The workshop', text: 'Your confirmed gift appears on Santa’s workbench.' },
  { id: 'packing', title: 'Into the stocking', text: 'It floats into a red stocking and the ribbon ties itself.' },
  { id: 'santa', title: 'Santa arrives', text: 'The doors swing open and Santa loads the sleigh.' },
  { id: 'flight', title: 'Through the night', text: 'Reindeer lift off over a sleeping, snowy village.' },
  { id: 'doorstep', title: 'The doorstep', text: 'A soft landing, and the gift is set down with care.' },
  { id: 'doorbell', title: 'Ding-dong', text: 'One ring of the bell, a wave, and he’s gone.' },
];

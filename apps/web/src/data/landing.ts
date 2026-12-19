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
  /** Catalog product id; its studio photo is in public/products. */
  photo: string;
  note: string;
}

export const currency = '₹';

export const wishlistPreviews: WishlistPreview[] = [
  { id: 'w1', name: 'Hand-painted ceramic mug set', price: 1499, owner: 'Snowflake 07', priority: 'Would love', tone: 'cream', photo: 'handmade-05', note: 'Slow Sunday mornings, always with a second cup.' },
  { id: 'w2', name: 'Coffee table photography book', price: 1499, owner: 'Jolly Elf', priority: 'Dream gift', tone: 'red', photo: 'books-05', note: 'Dreams of mountains between meetings.' },
  { id: 'w3', name: 'Wired studio headphones', price: 899, owner: 'Mystery Reindeer', priority: 'Dream gift', tone: 'green', photo: 'music-04', note: 'Long commute, longer playlists.' },
  { id: 'w4', name: 'Money plant in a ceramic planter', price: 449, owner: 'Snowflake 07', priority: 'Nice to have', tone: 'gold', photo: 'plants-02', note: 'Every windowsill needs something green.' },
  { id: 'w5', name: 'Fountain pen gift set', price: 899, owner: 'Twinkle 12', priority: 'Would love', tone: 'red', photo: 'stationery-04', note: 'Still writes letters, the proper way.' },
  { id: 'w6', name: 'Scented soy candle jar', price: 449, owner: 'Jolly Elf', priority: 'Nice to have', tone: 'green', photo: 'decor-02', note: 'Always the coldest one in the room.' },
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
// Mirrors the real chat: fixed questions, tap-to-answer replies and stickers. No free text anywhere.
export const treeMessages: TreeMessage[] = [
  { id: 'm1', kind: 'envelope', sender: 'Your Santa', label: 'Question', text: 'Favourite colour?', appearAt: 0.12 },
  { id: 'm2', kind: 'tag', sender: 'Wobbly Star', label: 'Answer', text: 'Green 🌲', appearAt: 0.28 },
  { id: 'm3', kind: 'star', sender: 'Your Santa', label: 'Question', text: 'Tea or coffee?', appearAt: 0.44 },
  { id: 'm4', kind: 'bauble', sender: 'Wobbly Star', label: 'Answer', text: 'Coffee', appearAt: 0.58 },
  { id: 'm5', kind: 'candy', sender: 'Jolly Scarf', label: 'Cheer', text: '✨ Can’t wait!', appearAt: 0.72 },
  { id: 'm6', kind: 'envelope', sender: 'Wobbly Star', label: 'Sticker', text: '💌 Thank you, Santa!', appearAt: 0.85 },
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

/**
 * MOCK DATA — example gifts for the gift selection screen and the delivery
 * film. No real products, prices or stock; replace with API data later.
 */
export type GiftIcon = 'coffee' | 'book' | 'headphones' | 'flower' | 'camera' | 'shirt' | 'candle' | 'puzzle';

export interface GiftOption {
  id: string;
  name: string;
  price: number;
  tone: 'red' | 'green' | 'gold' | 'cream';
  icon: GiftIcon;
  fromWishlist: boolean;
  why: string;
}

export const recipientAlias = 'Mystery Reindeer';
export const giftBudget = 1500;

export const giftOptions: GiftOption[] = [
  { id: 'g-mug', name: 'Hand-thrown ceramic mug set', price: 1450, tone: 'cream', icon: 'coffee', fromWishlist: true, why: 'On their wishlist · loves slow mornings' },
  { id: 'g-poetry', name: 'Cloth-bound poetry collection', price: 899, tone: 'red', icon: 'book', fromWishlist: true, why: 'On their wishlist · reads a poem a night' },
  { id: 'g-scarf', name: 'Merino winter scarf', price: 1350, tone: 'green', icon: 'shirt', fromWishlist: false, why: 'Matches their favourite colour, forest green' },
  { id: 'g-candle', name: 'Pine & clove soy candle', price: 650, tone: 'gold', icon: 'candle', fromWishlist: false, why: 'Cosy pick · fits “home & comfort”' },
  { id: 'g-puzzle', name: '1000-piece winter village puzzle', price: 1199, tone: 'green', icon: 'puzzle', fromWishlist: false, why: 'They listed puzzles as a hobby' },
  { id: 'g-wreath', name: 'Dried-flower wreath kit', price: 1200, tone: 'gold', icon: 'flower', fromWishlist: true, why: 'On their wishlist · weekend crafter' },
  { id: 'g-headphones', name: 'Wireless studio headphones', price: 2999, tone: 'red', icon: 'headphones', fromWishlist: true, why: 'Dream gift · over budget' },
  { id: 'g-camera', name: 'Instant film camera', price: 2750, tone: 'cream', icon: 'camera', fromWishlist: false, why: 'Popular pick · over budget' },
];

export const findGift = (id?: string) => giftOptions.find((g) => g.id === id);

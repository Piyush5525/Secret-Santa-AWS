import { describe, expect, it } from 'vitest';
import { addDays, computeOrderBy, deliveryDays } from '../src';

const delhi = { city: 'Delhi', state: 'Delhi' };
const mumbai = { city: 'Mumbai', state: 'Maharashtra' };
const pune = { city: 'Pune', state: 'Maharashtra' };

describe('7.4 delivery days', () => {
  it('same city = 2 + 1 packing day', () => {
    expect(deliveryDays(mumbai, { ...mumbai })).toBe(3);
    expect(deliveryDays(mumbai, { city: ' mumbai ', state: 'MAHARASHTRA' })).toBe(3);
  });

  it('same state, different city = 4 + 1', () => {
    expect(deliveryDays(mumbai, pune)).toBe(5);
  });

  it('different state = 6 + 1', () => {
    expect(deliveryDays(delhi, mumbai)).toBe(7);
  });

  it('two different "Other" towns in one state are never "same city"', () => {
    const a = { city: 'Other', state: 'Goa' };
    const b = { city: 'Other', state: 'Goa' };
    expect(deliveryDays(a, b)).toBe(5);
  });
});

describe('7.4 event order-by date', () => {
  it('addDays handles month and year boundaries', () => {
    expect(addDays('2026-12-25', -7)).toBe('2026-12-18');
    expect(addDays('2026-12-30', 3)).toBe('2027-01-02');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
  });

  it('uses the maximum over all pairs, giving one date for everyone', () => {
    const result = computeOrderBy({
      giftDay: '2026-12-25',
      today: '2026-12-01',
      pairs: [
        { from: mumbai, to: mumbai }, // 3
        { from: mumbai, to: pune }, // 5
        { from: delhi, to: mumbai }, // 7  <- max
      ],
    });
    expect(result).toEqual({ orderBy: '2026-12-18', tight: false });
    expect(Object.keys(result).sort()).toEqual(['orderBy', 'tight']); // no per-pair days leak
  });

  it('only same-city pairs: gift day minus 3', () => {
    const r = computeOrderBy({
      giftDay: '2026-12-25',
      today: '2026-12-01',
      pairs: [{ from: mumbai, to: mumbai }],
    });
    expect(r.orderBy).toBe('2026-12-22');
  });

  it('only same-state pairs: gift day minus 5', () => {
    const r = computeOrderBy({
      giftDay: '2026-12-25',
      today: '2026-12-01',
      pairs: [{ from: mumbai, to: pune }],
    });
    expect(r.orderBy).toBe('2026-12-20');
  });

  it('is not tight when the date is today', () => {
    const r = computeOrderBy({
      giftDay: '2026-12-25',
      today: '2026-12-18',
      pairs: [{ from: delhi, to: mumbai }],
    });
    expect(r).toEqual({ orderBy: '2026-12-18', tight: false });
  });

  it('uses tomorrow and flags tight when the date is in the past', () => {
    const r = computeOrderBy({
      giftDay: '2026-12-25',
      today: '2026-12-22',
      pairs: [{ from: delhi, to: mumbai }],
    });
    expect(r).toEqual({ orderBy: '2026-12-23', tight: true });
  });
});

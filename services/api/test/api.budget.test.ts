import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createTestApi, GIFT_DAY, type TestApi } from './harness';

let api: TestApi;
beforeAll(async () => {
  api = await createTestApi();
});
afterAll(() => api.cleanup());

describe('POST /events: minimum budget of 300', () => {
  it('refuses anything below 300 with a clear message, and accepts 300', async () => {
    const u = await api.login();
    const create = (budgetInr: unknown) =>
      api.call('POST', '/events', {
        token: u.token,
        body: { name: 'Budget test', budgetInr, giftDay: GIFT_DAY },
      });

    for (const low of [0, 1, 199, 249, 299]) {
      const res = await create(low);
      expect(res.status, String(low)).toBe(400);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
      expect(res.body.error.details.fields.budgetInr).toBe(
        'The minimum budget is ₹300, so everyone has enough gifts to choose from.',
      );
    }
    expect((await create(300)).status).toBe(201);
    expect((await create(301)).status).toBe(201);
    expect((await create(10_000)).status).toBe(201);

    const high = await create(10_001);
    expect(high.status).toBe(400);
    expect(high.body.error.details.fields.budgetInr).toBe('The maximum budget is ₹10000.');
    expect((await create(500.5)).body.error.details.fields.budgetInr).toMatch(/whole number/);
    expect((await create('500')).status).toBe(400);
    expect((await create(undefined)).status).toBe(400);
  });
});

describe('an event with the minimum budget of 300', () => {
  it('gives every member at least 3 catalog items and 3 suggestions, and they can order', async () => {
    const ev = await api.drawnEvent(5, { budgetInr: 300 });
    expect(
      (await api.call('GET', `/events/${ev.eventId}`, { token: ev.organizer.token })).body
        .budgetInr,
    ).toBe(300);

    for (const u of ev.users) {
      const match = await api.call('GET', `/events/${ev.eventId}/me/match`, { token: u.token });
      const { likes, dislikes } = match.body.receiver;
      expect(match.body.budgetInr).toBe(300);

      const cat = await api.call('GET', `/events/${ev.eventId}/me/catalog`, { token: u.token });
      expect(cat.body.products.length).toBeGreaterThanOrEqual(3);
      const sug = await api.call('GET', `/events/${ev.eventId}/me/suggestions`, { token: u.token });
      expect(sug.body.ideas.length).toBeGreaterThanOrEqual(3);
      expect(sug.body.ideas.length).toBeLessThanOrEqual(5);

      for (const p of [
        ...cat.body.products,
        ...sug.body.ideas.map((i: { product: unknown }) => i.product),
      ]) {
        expect(likes).toContain(p.category);
        expect(dislikes).not.toContain(p.category);
        expect(p.priceInr).toBeLessThanOrEqual(300);
      }
      const placed = await api.call('POST', `/events/${ev.eventId}/me/order`, {
        token: u.token,
        body: { productId: cat.body.products[0].productId },
      });
      expect(placed.status).toBe(201);
    }
  });
});

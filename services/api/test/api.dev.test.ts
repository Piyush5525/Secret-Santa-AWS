import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createRouter } from '../src/router';
import { createTestApi, type TestApi, type TestUser } from './harness';

let api: TestApi;
let ops: TestUser;
beforeAll(async () => {
  api = await createTestApi();
  ops = await api.login('ops@local.test');
});
afterAll(() => api.cleanup());
beforeEach(() => {
  api.clock.now = new Date('2026-12-10T06:00:00.000Z');
});

const remindersRun = (token?: string, query = '') =>
  api.call('POST', `/dev/jobs/reminders/run${query}`, token ? { token } : {});
const fulfilmentRun = (token?: string) =>
  api.call('POST', '/dev/jobs/fulfilment/run', token ? { token } : {});

async function profileReminders(user: TestUser) {
  return (await api.repo.listNotifications(user.memberId!, 100)).filter(
    (n) => n.type === 'PROFILE_REMINDER',
  );
}

describe('POST /dev/jobs/reminders/run', () => {
  it('runs the reminders now; force=true ignores the once-a-day rule', async () => {
    const ev = await api.createEvent(3); // nobody has a profile yet
    const lazy = ev.users[1]!;

    const first = await remindersRun(ops.token);
    expect(first.status).toBe(200);
    expect(first.body).toMatchObject({ job: 'reminders', force: false });
    expect(first.body.sent).toBeGreaterThanOrEqual(3);
    expect(await profileReminders(lazy)).toHaveLength(1);

    // the normal rule: the same reminder is not sent twice in a day
    const again = await remindersRun(ops.token);
    expect(again.body.sent).toBe(0);
    expect((await remindersRun(ops.token, '?force=false')).body.sent).toBe(0);
    expect((await remindersRun(ops.token, '?force=yes')).body.force).toBe(false); // only "true" counts
    expect(await profileReminders(lazy)).toHaveLength(1);

    // forced: a fun reminder again, right now, same day
    const forced = await remindersRun(ops.token, '?force=true');
    expect(forced.body).toMatchObject({ job: 'reminders', force: true });
    expect(forced.body.sent).toBeGreaterThanOrEqual(3);
    expect(await profileReminders(lazy)).toHaveLength(2);
    const texts = (await profileReminders(lazy)).map((n) => n.text);
    for (const t of texts) expect(t).toMatch(/profile/i);

    // forcing does not change who gets what: people with finished profiles still get none
    await api.fillProfiles(ev.eventId, ev.users);
    await remindersRun(ops.token, '?force=true');
    expect(await profileReminders(lazy)).toHaveLength(2);
  });

  it('needs an ops token', async () => {
    const regular = await api.login();
    expect((await remindersRun()).status).toBe(401);
    expect((await remindersRun(undefined, '?force=true')).status).toBe(401);
    expect((await remindersRun(regular.token, '?force=true')).status).toBe(403);
    expect((await remindersRun('not-a-token')).status).toBe(401);
  });
});

describe('POST /dev/jobs/fulfilment/run', () => {
  it('runs the simulator now: nothing moves early, one step once an order has waited', async () => {
    const ev = await api.drawnEvent(3);
    const giver = ev.users[1]!;
    const cat = await api.call('GET', `/events/${ev.eventId}/me/catalog`, { token: giver.token });
    const placed = await api.call('POST', `/events/${ev.eventId}/me/order`, {
      token: giver.token,
      body: { productId: cat.body.products[0].productId },
    });
    const status = async () => (await api.repo.getOrder(placed.body.orderId))!.status;

    const early = await fulfilmentRun(ops.token);
    expect(early.status).toBe(200);
    expect(early.body).toMatchObject({ job: 'fulfilment' });
    expect(await status()).toBe('PLACED');

    api.clock.now = new Date(api.clock.now.getTime() + 31_000);
    const ready = await fulfilmentRun(ops.token);
    expect(ready.body.advanced).toBeGreaterThanOrEqual(1);
    expect(await status()).toBe('PACKED');
    expect((await fulfilmentRun(ops.token)).body.advanced).toBe(0); // too soon for the next step
  });

  it('needs an ops token', async () => {
    const regular = await api.login();
    expect((await fulfilmentRun()).status).toBe(401);
    expect((await fulfilmentRun(regular.token)).status).toBe(403);
  });
});

describe('the dev job endpoints only exist when APP_ENV=local', () => {
  it('are not registered otherwise', async () => {
    const notLocal = createRouter({
      ...api.ctx,
      config: { ...api.config, appEnv: 'aws' as never },
    });
    for (const path of [
      '/dev/jobs/reminders/run',
      '/dev/jobs/fulfilment/run',
      '/dev/jobs/reminders/run?force=true',
    ]) {
      const event = {
        rawPath: path.split('?')[0]!,
        headers: { authorization: `Bearer ${ops.token}` },
        body: null,
        requestContext: { http: { method: 'POST' } },
      };
      expect(notLocal.patternOf(event)).toBeNull();
      expect((await notLocal.handle(event)).statusCode).toBe(404);
    }
    // while the local router does have them
    const local = createRouter(api.ctx);
    const probe = {
      rawPath: '/dev/jobs/fulfilment/run',
      headers: {},
      requestContext: { http: { method: 'POST' } },
    };
    expect(local.patternOf(probe)).toBe('/dev/jobs/fulfilment/run');
  });
});

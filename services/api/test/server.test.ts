import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { loadProducts, writeProductImages } from '../../../seed/catalog';
import { createHttpServer } from '../src/server';
import { createTestApi, type TestApi } from './harness';

let api: TestApi;
let server: Server;
let base = '';

beforeAll(async () => {
  api = await createTestApi();
  writeProductImages(loadProducts());
  server = createHttpServer(api.ctx);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(async () => {
  await new Promise((resolve) => server.close(resolve));
  await api.cleanup();
});

describe('local HTTP server', () => {
  it('serves /health and sends CORS headers for the test page origin', async () => {
    const res = await fetch(`${base}/health`);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
    expect(res.headers.get('access-control-allow-origin')).toBe('http://localhost:5173');
  });

  it('answers CORS preflight requests', async () => {
    const res = await fetch(`${base}/events`, {
      method: 'OPTIONS',
      headers: { origin: 'http://localhost:5173' },
    });
    expect(res.status).toBe(204);
    expect(res.headers.get('access-control-allow-methods')).toContain('PUT');
    expect(res.headers.get('access-control-allow-headers')).toContain('Authorization');
  });

  it('allows the separate test UI origin', async () => {
    const res = await fetch(`${base}/health`, {
      headers: { origin: 'http://localhost:5174' },
    });
    expect(res.status).toBe(200);
    expect(res.headers.get('access-control-allow-origin')).toBe('http://localhost:5174');
  });

  it('runs the same handlers over HTTP, including the 429 Retry-After header', async () => {
    const send = () =>
      fetch(`${base}/auth/start`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email: 'http@example.com' }),
      });
    expect((await send()).status).toBe(200);
    const again = await send();
    expect(again.status).toBe(429);
    expect(again.headers.get('retry-after')).toBe('30');
    expect((await again.json()).error.code).toBe('RATE_LIMITED');
  });

  it('returns JSON errors for unknown routes, bad JSON and oversized bodies', async () => {
    const missing = await fetch(`${base}/nope`);
    expect(missing.status).toBe(404);
    expect((await missing.json()).error.code).toBe('NOT_FOUND');

    const bad = await fetch(`${base}/auth/start`, { method: 'POST', body: '{oops' });
    expect(bad.status).toBe(400);

    const huge = await fetch(`${base}/auth/start`, {
      method: 'POST',
      body: 'x'.repeat(100_000),
    }).catch(() => null);
    // The server may close the connection once the limit is hit; either way it never processes it.
    if (huge) expect(huge.status).toBe(413);
  });

  it('serves product images from seed/images only', async () => {
    const ok = await fetch(`${base}/images/books-01.svg`);
    expect(ok.status).toBe(200);
    expect(ok.headers.get('content-type')).toBe('image/svg+xml');
    expect(await ok.text()).toContain('<svg');
  });

  it('blocks path traversal and anything that is not a product SVG', async () => {
    const attempts = [
      '/images/..%2F..%2Fpackage.json',
      '/images/%2e%2e%2f%2e%2e%2fpackage.json',
      '/images/..%5C..%5Cpackage.json',
      '/images/%2e%2e/package.json',
      '/images/....//package.json',
      '/images/books-01.png',
      '/images/books-01.svg%00.png',
      '/images/C:%2FWindows%2Fwin.ini',
      '/images/%2Fetc%2Fpasswd',
      '/images/.env',
      '/images/',
      '/images/does-not-exist.svg',
      '/images/%E0%A4%A.svg', // broken percent-encoding
    ];
    for (const path of attempts) {
      const res = await fetch(`${base}${path}`);
      expect(res.status, path).toBe(404);
      expect(res.headers.get('content-type')).not.toBe('image/svg+xml');
      const text = await res.text();
      expect(text).not.toContain('secret-santa-sorted'); // would be the root package.json
    }
  });

  it('logs only the method, the route pattern, status and time', async () => {
    api.logs.length = 0;
    const user = await api.login('logcheck@example.com');
    const created = await fetch(`${base}/events`, {
      method: 'POST',
      headers: { authorization: `Bearer ${user.token}`, 'content-type': 'application/json' },
      body: JSON.stringify({ name: 'Log Test', budgetInr: 1000, giftDay: '2026-12-25' }),
    });
    const { eventId, inviteCode } = await created.json();
    await fetch(`${base}/events/${eventId}`, {
      headers: { authorization: `Bearer ${user.token}` },
    });
    await fetch(`${base}/invites/${inviteCode}`);
    await fetch(`${base}/images/books-01.svg`);
    await fetch(`${base}/some/unknown/path/with-id-123`);

    const lines = api.logs.filter((l) => /^(GET|POST|PUT|DELETE|OPTIONS) /.test(l));
    expect(lines.map((l) => l.replace(/ \d+ms$/, ''))).toEqual([
      'POST /events 201',
      'GET /events/:id 200',
      'GET /invites/:code 200',
      'GET /images/:file 200',
      'GET unmatched 404',
    ]);
    const all = api.logs.join('\n');
    expect(all).not.toContain(eventId);
    expect(all).not.toContain(inviteCode);
    expect(all).not.toContain('logcheck@example.com');
    expect(all).not.toContain(user.token);
  });
});

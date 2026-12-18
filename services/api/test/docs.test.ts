import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { exactTimesIn } from '../../../scripts/lib/privacyScan';
import {
  DOCS_PATH,
  generateApiDocs,
  listRoutes,
  routesMissingFromDocs,
} from '../../../scripts/gen-api-docs';
import type { Context } from '../src/context';

const read = () => readFileSync(DOCS_PATH, 'utf8').replace(/\r\n/g, '\n');

describe('docs/API.md', () => {
  it('lists every route the server has, and nothing the server does not have', async () => {
    const local = { config: { appEnv: 'local' } } as unknown as Context;
    const routes = listRoutes(local);
    expect(routes).toHaveLength(38); // 31 from the spec + unboxing reaction + 3 guess-your-Santa + draw reset + 2 dev job helpers
    expect(await routesMissingFromDocs(routes)).toEqual({ undocumented: [], unknown: [] });
    // the dev-only routes are not there at all when APP_ENV is not local
    const notLocal = listRoutes({ config: { appEnv: 'aws' } } as unknown as Context);
    expect(notLocal.filter((r) => r.includes('/dev/') || r.endsWith('/draw/reset'))).toEqual([]);
  });

  it('is up to date: it matches what the generator produces from the real API', async () => {
    const generated = (await generateApiDocs()).replace(/\r\n/g, '\n');
    expect(generated.length).toBeGreaterThan(20_000);
    if (generated !== read()) {
      throw new Error('docs/API.md is out of date. Run `npm run docs:api` and commit the result.');
    }
  }, 120_000);

  it('is reproducible: two runs give the same document', async () => {
    const [a, b] = [await generateApiDocs(), await generateApiDocs()];
    expect(a).toBe(b);
  }, 240_000);

  it('only shows a time of day where one is meant to exist (login expiry, ops createdAt)', () => {
    const lines = read().split('\n');
    const offenders = lines.filter(
      (line) => exactTimesIn(line).length > 0 && !/"expiresAt"|"createdAt"/.test(line),
    );
    expect(offenders).toEqual([]);
  });

  it('documents the privacy-relevant behaviour: dates only, no order/delivery cheers, packed notice', () => {
    const doc = read();
    expect(doc).toContain('**date only**');
    expect(doc).not.toContain('cheer-order-placed');
    expect(doc).not.toContain('cheer-gift-arrived');
    expect(doc).toContain('It stays `NONE` while the order is only PLACED');
    expect(doc).toContain('/images/books-01.svg');
    expect(doc).not.toMatch(/Bearer eyJ/); // tokens are masked
  });
});

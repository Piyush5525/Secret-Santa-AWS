import { describe, expect, it } from 'vitest';
import { CITIES, INDIAN_STATES } from '@sss/shared';
import { mulberry32 } from '@sss/core';
import {
  GIFT_DAY_TODAY,
  MAX_WORDS,
  TEMPLATES,
  TemplateMessageWriter,
} from '../../src/adapters/local/templateMessageWriter';
import type { MessageKind } from '../../src/ports/messageWriter';
import { loadProducts } from '../../../../seed/catalog';

const MAIN_KINDS = [
  'PROFILE_REMINDER',
  'MATCH_READY',
  'ORDER_REMINDER',
  'GIFT_ON_ITS_WAY',
  'GIFT_ARRIVED',
  'COUNTDOWN',
  'MATCH_CHANGED',
] as const satisfies readonly MessageKind[];

const ALL_KINDS = Object.keys(TEMPLATES) as MessageKind[];
const words = (s: string) => s.trim().split(/\s+/).length;

/** Every text a kind can produce, for several countdown values. */
function allTexts(kind: MessageKind): string[] {
  const out: string[] = [];
  const t = TEMPLATES[kind] as Array<string | ((d: string) => string)>;
  for (const variant of t) {
    if (typeof variant === 'function') {
      for (const d of ['a few days', '1 day', '2 days', '30 days']) out.push(variant(d));
    } else {
      out.push(variant);
    }
  }
  if (kind === 'COUNTDOWN') out.push(...GIFT_DAY_TODAY);
  return out;
}

describe('MessageWriter templates', () => {
  it('has at least 5 variants for each of the 7 main kinds', () => {
    for (const kind of MAIN_KINDS) {
      expect(TEMPLATES[kind].length, kind).toBeGreaterThanOrEqual(5);
    }
    expect(GIFT_DAY_TODAY.length).toBeGreaterThanOrEqual(5);
  });

  it('keeps every message to 25 words or fewer, on one line, with no leftovers', () => {
    for (const kind of ALL_KINDS) {
      for (const text of allTexts(kind)) {
        expect(words(text), text).toBeLessThanOrEqual(MAX_WORDS);
        expect(words(text), text).toBeGreaterThanOrEqual(4);
        expect(text).not.toMatch(/[\n\r{}]|undefined|NaN|null/);
      }
    }
  });

  it('never mentions a city, a state or a product', () => {
    const forbidden = [
      ...CITIES.map((c) => c.name),
      ...INDIAN_STATES,
      ...loadProducts().map((p) => p.title),
    ];
    for (const kind of ALL_KINDS) {
      for (const text of allTexts(kind)) {
        for (const word of forbidden) {
          expect(text.toLowerCase(), `${kind}: "${text}" mentions ${word}`).not.toMatch(
            new RegExp(`\\b${word.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`),
          );
        }
      }
    }
  });

  it('has no duplicate variants', () => {
    for (const kind of MAIN_KINDS) {
      const texts = allTexts(kind);
      expect(new Set(texts).size, kind).toBe(texts.length);
    }
  });

  it('keeps the promised meaning in every variant', () => {
    for (const t of TEMPLATES.GIFT_ON_ITS_WAY) expect(t).toMatch(/on its way/i);
    for (const t of TEMPLATES.GIFT_ARRIVED) expect(t).toMatch(/arrived/i);
    for (const t of TEMPLATES.MATCH_READY) expect(t).toMatch(/match is ready|names are drawn/i);
    for (const t of TEMPLATES.MATCH_CHANGED) expect(t).toMatch(/match|someone new/i);
    for (const t of TEMPLATES.ORDER_REMINDER) expect(t).toMatch(/order|gift|pick|choose/i);
    for (const t of TEMPLATES.PROFILE_REMINDER) expect(t).toMatch(/profile/i);
    // the receiver's messages never name the product and never mention a giver by name
    for (const t of [...TEMPLATES.GIFT_ON_ITS_WAY, ...TEMPLATES.GIFT_ARRIVED]) {
      expect(t).not.toMatch(/from [A-Z][a-z]+ [A-Z]/);
    }
  });

  it('uses the exact promised wording for the fixed notices', () => {
    expect(TEMPLATES.GIVER_FREED).toEqual(['Your match left the event, no gift needed from you.']);
    expect(TEMPLATES.GIFT_RESENT).toEqual(['Your gift is being re-sent.']);
  });
});

describe('TemplateMessageWriter', () => {
  it('picks variants at random: every variant shows up, the same seed gives the same text', async () => {
    for (const kind of MAIN_KINDS.filter((k) => k !== 'COUNTDOWN')) {
      const writer = new TemplateMessageWriter(mulberry32(7));
      const seen = new Set<string>();
      for (let i = 0; i < 200; i++) seen.add(await writer.write(kind));
      expect(seen.size, kind).toBe(TEMPLATES[kind].length);

      const a = new TemplateMessageWriter(mulberry32(99));
      const b = new TemplateMessageWriter(mulberry32(99));
      for (let i = 0; i < 10; i++) expect(await a.write(kind)).toBe(await b.write(kind));
    }
  });

  it('never goes out of range at the edges of the random source', async () => {
    const first = new TemplateMessageWriter(() => 0);
    const last = new TemplateMessageWriter(() => 0.9999999999);
    expect(await first.write('MATCH_READY')).toBe(TEMPLATES.MATCH_READY[0]);
    expect(await last.write('MATCH_READY')).toBe(TEMPLATES.MATCH_READY.at(-1));
  });

  it('writes the countdown with the right number of days', async () => {
    const writer = new TemplateMessageWriter(mulberry32(3));
    const seen = new Set<string>();
    for (let i = 0; i < 100; i++) seen.add(await writer.write('COUNTDOWN', { daysLeft: 3 }));
    expect(seen.size).toBeGreaterThanOrEqual(5);
    for (const text of seen) {
      expect(text).toContain('3 days');
      expect(words(text)).toBeLessThanOrEqual(MAX_WORDS);
    }
    for (let i = 0; i < 30; i++) {
      const one = await writer.write('COUNTDOWN', { daysLeft: 1 });
      expect(one).toContain('1 day');
      expect(one).not.toContain('1 days');
    }
    expect(await writer.write('COUNTDOWN')).toContain('a few days');
  });

  it('says it is gift day when no days are left', async () => {
    const writer = new TemplateMessageWriter(mulberry32(5));
    for (const daysLeft of [0, -2]) {
      const text = await writer.write('COUNTDOWN', { daysLeft });
      expect(GIFT_DAY_TODAY).toContain(text);
      expect(text).not.toMatch(/\d/);
    }
  });

  it('cannot be given names: extra context is ignored', async () => {
    const writer = new TemplateMessageWriter(mulberry32(1));
    const text = await writer.write('MATCH_READY', { name: 'Riya', city: 'Pune' } as never);
    expect(text).not.toMatch(/Riya|Pune/);
    for (const kind of ALL_KINDS) {
      const out = await writer.write(kind, { name: 'Riya', city: 'Pune', daysLeft: 2 } as never);
      expect(out).not.toMatch(/Riya|Pune/);
    }
  });
});

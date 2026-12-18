import { describe, expect, it } from 'vitest';
import {
  CATEGORIES,
  CHAT_QUESTIONS,
  CITIES,
  ERROR_CODES,
  ERROR_HTTP_STATUS,
  EVENT_CHEERS,
  INDIAN_STATES,
  INTEREST_TAGS,
  NICKNAME_ADJECTIVES,
  NICKNAME_NOUNS,
  STICKERS,
  AppError,
  answerBelongsToQuestion,
} from '../src';

describe('shared constants', () => {
  it('has the sizes the spec asks for', () => {
    expect(CATEGORIES).toHaveLength(12);
    expect(INTEREST_TAGS.length).toBeGreaterThanOrEqual(30);
    expect(NICKNAME_ADJECTIVES).toHaveLength(40);
    expect(NICKNAME_NOUNS).toHaveLength(40);
    expect(CHAT_QUESTIONS).toHaveLength(12);
    expect(STICKERS).toHaveLength(12);
    expect(EVENT_CHEERS.map((c) => c.id)).toEqual(['cheer-cant-wait']);
    expect(CITIES.length).toBeGreaterThanOrEqual(40);
  });

  it('has no duplicates in any list', () => {
    const unique = (xs: readonly string[]) => new Set(xs).size === xs.length;
    expect(unique(CATEGORIES)).toBe(true);
    expect(unique(INTEREST_TAGS)).toBe(true);
    expect(unique(NICKNAME_ADJECTIVES)).toBe(true);
    expect(unique(NICKNAME_NOUNS)).toBe(true);
    expect(unique(CHAT_QUESTIONS.map((x) => x.id))).toBe(true);
    expect(unique(CHAT_QUESTIONS.flatMap((x) => x.answers.map((a) => a.id)))).toBe(true);
    expect(unique([...STICKERS, ...EVENT_CHEERS].map((s) => s.id))).toBe(true);
    expect(unique(CITIES.map((c) => c.name))).toBe(true);
  });

  it('every city state is a known state', () => {
    for (const c of CITIES) expect(INDIAN_STATES).toContain(c.state);
  });

  it('ties answers to their own question only', () => {
    const colour = CHAT_QUESTIONS[0]!;
    const size = CHAT_QUESTIONS[1]!;
    expect(answerBelongsToQuestion(colour.id, colour.answers[0]!.id)).toBe(true);
    expect(answerBelongsToQuestion(size.id, colour.answers[0]!.id)).toBe(false);
  });

  it('maps every error code to an HTTP status', () => {
    for (const code of ERROR_CODES) expect(ERROR_HTTP_STATUS[code]).toBeGreaterThanOrEqual(400);
    expect(new AppError('FORBIDDEN').status).toBe(403);
  });
});

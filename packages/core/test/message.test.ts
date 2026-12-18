import { describe, expect, it } from 'vitest';
import { AppError, CHAT_QUESTIONS, EVENT_CHEERS, STICKERS } from '@sss/shared';
import { assertValidMessage, validateMessage } from '../src';

const q = CHAT_QUESTIONS[0]!;
const otherQ = CHAT_QUESTIONS[1]!;
const answer = q.answers[0]!.id;
const sticker = STICKERS[0]!.id;
const cheer = EVENT_CHEERS[0]!.id;
const asked = [q.id];

const ok = (input: unknown, thread: 'to-my-receiver' | 'to-my-santa' | 'event') =>
  validateMessage(input, { thread, askedQuestionIds: asked });

describe('7.8 message validation: shapes', () => {
  it('accepts a question from a Santa', () => {
    expect(ok({ questionId: q.id }, 'to-my-receiver')).toEqual({
      ok: true,
      message: { questionId: q.id },
      fromRole: 'SANTA',
    });
  });

  it('accepts an answer from a receiver to an asked question', () => {
    expect(ok({ questionId: q.id, answerId: answer }, 'to-my-santa')).toEqual({
      ok: true,
      message: { questionId: q.id, answerId: answer },
      fromRole: 'RECEIVER',
    });
  });

  it('accepts stickers in every thread', () => {
    expect(ok({ stickerId: sticker }, 'to-my-receiver')).toMatchObject({
      ok: true,
      fromRole: 'SANTA',
    });
    expect(ok({ stickerId: sticker }, 'to-my-santa')).toMatchObject({
      ok: true,
      fromRole: 'RECEIVER',
    });
    expect(ok({ stickerId: sticker }, 'event')).toEqual({
      ok: true,
      message: { stickerId: sticker },
    });
  });

  it('rejects anything that is not a plain object', () => {
    for (const bad of [null, undefined, 'hi', 42, [], [{ stickerId: sticker }]]) {
      expect(ok(bad, 'to-my-receiver').ok).toBe(false);
    }
  });

  it('rejects free text and unknown fields', () => {
    expect(ok({ text: 'hello' }, 'to-my-receiver').ok).toBe(false);
    expect(ok({ questionId: q.id, text: 'hello' }, 'to-my-receiver').ok).toBe(false);
    expect(ok({ stickerId: sticker, fromRole: 'SANTA' }, 'to-my-receiver').ok).toBe(false);
    expect(ok({ stickerId: sticker, senderId: 'abc' }, 'to-my-receiver').ok).toBe(false);
  });

  it('rejects empty objects, non-string and empty values', () => {
    expect(ok({}, 'to-my-receiver').ok).toBe(false);
    expect(ok({ questionId: 5 }, 'to-my-receiver').ok).toBe(false);
    expect(ok({ stickerId: '' }, 'to-my-receiver').ok).toBe(false);
    expect(ok({ stickerId: null }, 'to-my-receiver').ok).toBe(false);
  });

  it('rejects unknown question, answer and sticker ids', () => {
    expect(ok({ questionId: 'q-made-up' }, 'to-my-receiver').ok).toBe(false);
    expect(ok({ questionId: q.id, answerId: 'nope' }, 'to-my-santa').ok).toBe(false);
    expect(ok({ stickerId: 'poop' }, 'to-my-receiver').ok).toBe(false);
    expect(ok({ stickerId: 'poop' }, 'event').ok).toBe(false);
  });

  it('rejects an answer that belongs to a different question', () => {
    expect(ok({ questionId: otherQ.id, answerId: answer }, 'to-my-santa').ok).toBe(false);
  });

  it('rejects mixing a sticker with a question or answer', () => {
    expect(ok({ stickerId: sticker, questionId: q.id }, 'to-my-receiver').ok).toBe(false);
    expect(ok({ stickerId: sticker, answerId: answer }, 'to-my-santa').ok).toBe(false);
  });

  it('rejects an answer without its questionId', () => {
    expect(ok({ answerId: answer }, 'to-my-santa').ok).toBe(false);
  });
});

describe('7.8 message validation: who may send what', () => {
  it('a Santa cannot answer', () => {
    expect(ok({ questionId: q.id, answerId: answer }, 'to-my-receiver').ok).toBe(false);
  });

  it('a receiver cannot ask questions', () => {
    expect(ok({ questionId: q.id }, 'to-my-santa').ok).toBe(false);
  });

  it('a receiver can only answer a question that was asked in the thread', () => {
    const notAsked = otherQ.answers[0]!.id;
    expect(ok({ questionId: otherQ.id, answerId: notAsked }, 'to-my-santa').ok).toBe(false);
    expect(
      validateMessage({ questionId: q.id, answerId: answer }, { thread: 'to-my-santa' }).ok,
    ).toBe(false);
  });

  it('the event thread allows only stickers and cheers', () => {
    expect(ok({ stickerId: cheer }, 'event')).toEqual({ ok: true, message: { stickerId: cheer } });
    expect(ok({ questionId: q.id }, 'event').ok).toBe(false);
    expect(ok({ questionId: q.id, answerId: answer }, 'event').ok).toBe(false);
  });

  it('cheers are not allowed in private threads', () => {
    expect(ok({ stickerId: cheer }, 'to-my-receiver').ok).toBe(false);
    expect(ok({ stickerId: cheer }, 'to-my-santa').ok).toBe(false);
  });
});

describe('assertValidMessage', () => {
  it('returns the message and role when valid', () => {
    expect(assertValidMessage({ stickerId: sticker }, { thread: 'to-my-receiver' })).toEqual({
      message: { stickerId: sticker },
      fromRole: 'SANTA',
    });
    expect(assertValidMessage({ stickerId: sticker }, { thread: 'event' })).toEqual({
      message: { stickerId: sticker },
    });
  });

  it('throws INVALID_MESSAGE (400) with a generic message when invalid', () => {
    try {
      assertValidMessage({ text: 'secret leak' }, { thread: 'to-my-receiver' });
      throw new Error('should have thrown');
    } catch (e) {
      expect(e).toBeInstanceOf(AppError);
      expect((e as AppError).code).toBe('INVALID_MESSAGE');
      expect((e as AppError).status).toBe(400);
      expect((e as AppError).message).not.toContain('secret leak');
    }
  });
});

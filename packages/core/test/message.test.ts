import { describe, expect, it } from 'vitest';
import { AppError, CHAT_EMOJIS, EVENT_CHEERS, QUICK_CHATS, STICKERS } from '@sss/shared';
import { assertValidMessage, validateMessage } from '../src';

const quick = QUICK_CHATS[0]!.id;
const emoji = CHAT_EMOJIS[0]!.id;
const sticker = STICKERS[0]!.id;
const cheer = EVENT_CHEERS[0]!.id;

type Thread = 'to-my-receiver' | 'to-my-santa' | 'event';
const ok = (input: unknown, thread: Thread) => validateMessage(input, { thread });

describe('chat rules: the Santa side (to-my-receiver)', () => {
  it('lets a Santa send a sticker or an emoji', () => {
    expect(ok({ stickerId: sticker }, 'to-my-receiver')).toEqual({
      ok: true,
      message: { stickerId: sticker },
      fromRole: 'SANTA',
    });
    expect(ok({ emojiId: emoji }, 'to-my-receiver')).toMatchObject({ ok: true, fromRole: 'SANTA' });
  });

  it('lets a Santa react to a message with an emoji', () => {
    expect(ok({ emojiId: emoji, replyTo: 'm1' }, 'to-my-receiver')).toMatchObject({
      ok: true,
      fromRole: 'SANTA',
    });
  });

  it('never lets a Santa send quick chats or typed text', () => {
    expect(ok({ quickId: quick }, 'to-my-receiver').ok).toBe(false);
    expect(ok({ text: 'hello' }, 'to-my-receiver').ok).toBe(false);
  });
});

describe('chat rules: the receiver side (to-my-santa)', () => {
  it('lets a receiver send a pre-made quick chat', () => {
    expect(ok({ quickId: quick }, 'to-my-santa')).toEqual({
      ok: true,
      message: { quickId: quick },
      fromRole: 'RECEIVER',
    });
  });

  it('lets a receiver type a short custom message', () => {
    expect(ok({ text: 'I love blue things!' }, 'to-my-santa')).toMatchObject({
      ok: true,
      fromRole: 'RECEIVER',
    });
  });

  it('refuses custom text that could reveal who they are', () => {
    for (const bad of ['', '   ', 'x'.repeat(101), 'mail me at a@b.com', 'see https://x.com', 'call 9876543210']) {
      expect(ok({ text: bad }, 'to-my-santa').ok).toBe(false);
    }
  });

  it('does not let a receiver send emojis, reactions or stickers', () => {
    expect(ok({ emojiId: emoji }, 'to-my-santa').ok).toBe(false);
    expect(ok({ emojiId: emoji, replyTo: 'm1' }, 'to-my-santa').ok).toBe(false);
    expect(ok({ stickerId: sticker }, 'to-my-santa').ok).toBe(false);
  });
});

describe('chat rules: general shape', () => {
  it('rejects anything that is not a plain object', () => {
    for (const bad of [null, undefined, 'hi', 42, [], [{ stickerId: sticker }]]) {
      expect(ok(bad, 'to-my-receiver').ok).toBe(false);
    }
  });

  it('rejects unknown fields, empty objects and mixed kinds', () => {
    expect(ok({ stickerId: sticker, fromRole: 'SANTA' }, 'to-my-receiver').ok).toBe(false);
    expect(ok({ stickerId: sticker, senderId: 'abc' }, 'to-my-receiver').ok).toBe(false);
    expect(ok({}, 'to-my-receiver').ok).toBe(false);
    expect(ok({ stickerId: sticker, emojiId: emoji }, 'to-my-receiver').ok).toBe(false);
    expect(ok({ quickId: quick, text: 'hi' }, 'to-my-santa').ok).toBe(false);
    expect(ok({ stickerId: sticker, replyTo: 'm1' }, 'to-my-receiver').ok).toBe(false);
  });

  it('rejects unknown ids', () => {
    expect(ok({ stickerId: 'poop' }, 'to-my-receiver').ok).toBe(false);
    expect(ok({ emojiId: 'poop' }, 'to-my-receiver').ok).toBe(false);
    expect(ok({ quickId: 'like:made-up' }, 'to-my-santa').ok).toBe(false);
  });

  it('the event thread allows only stickers and cheers', () => {
    expect(ok({ stickerId: cheer }, 'event')).toEqual({ ok: true, message: { stickerId: cheer } });
    expect(ok({ quickId: quick }, 'event').ok).toBe(false);
    expect(ok({ text: 'hi' }, 'event').ok).toBe(false);
    expect(ok({ emojiId: emoji }, 'event').ok).toBe(false);
  });

  it('cheers are not allowed in private threads', () => {
    expect(ok({ stickerId: cheer }, 'to-my-receiver').ok).toBe(false);
  });
});

describe('assertValidMessage', () => {
  it('returns the message and role when valid', () => {
    expect(assertValidMessage({ stickerId: sticker }, { thread: 'to-my-receiver' })).toEqual({
      message: { stickerId: sticker },
      fromRole: 'SANTA',
    });
  });

  it('throws INVALID_MESSAGE (400) with a generic message when invalid', () => {
    try {
      assertValidMessage({ text: 'secret leak' }, { thread: 'to-my-receiver' });
      throw new Error('should have thrown');
    } catch (e) {
      expect(e).toBeInstanceOf(AppError);
      expect((e as AppError).code).toBe('INVALID_MESSAGE');
      expect((e as AppError).message).not.toContain('secret leak');
    }
  });
});

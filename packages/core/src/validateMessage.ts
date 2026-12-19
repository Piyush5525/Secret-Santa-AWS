import {
  AppError,
  isEmojiId,
  isEventCheerId,
  isQuickChatId,
  isStickerId,
  validateCustomText,
  type MessageRole,
  type ThreadKind,
} from '@sss/shared';

export interface ValidMessage {
  stickerId?: string;
  emojiId?: string;
  replyTo?: string;
  quickId?: string;
  text?: string;
}

export type MessageCheck =
  | {
      ok: true;
      message: ValidMessage;
      /** SANTA / RECEIVER in private threads. Absent in the event thread (the API uses the nickname). */
      fromRole?: MessageRole;
    }
  | { ok: false; reason: string };

export interface MessageContext {
  thread: ThreadKind;
}

const ALLOWED_KEYS = new Set(['stickerId', 'emojiId', 'replyTo', 'quickId', 'text']);
const fail = (reason: string): MessageCheck => ({ ok: false, reason });

/**
 * Accept exactly one of: a sticker, an emoji, an emoji reacting to one message (emojiId + replyTo),
 * a quick chat, or a short custom text. Anything else is rejected. Who may send what:
 *  - Santa in to-my-receiver: quick chats and short custom text.
 *  - Receiver in to-my-santa: stickers, emojis and reactions only (they can never type a word).
 *  - event thread: stickers and the fixed event cheers.
 * Whether `replyTo` names a real message of the other person is checked by the API (it has the thread).
 */
export function validateMessage(input: unknown, ctx: MessageContext): MessageCheck {
  if (typeof input !== 'object' || input === null || Array.isArray(input)) {
    return fail('body must be an object');
  }
  const body = input as Record<string, unknown>;
  for (const key of Object.keys(body)) {
    if (!ALLOWED_KEYS.has(key)) return fail(`unknown field: ${key}`);
    if (typeof body[key] !== 'string' || body[key] === '') return fail(`${key} must be a string`);
  }
  const { stickerId, emojiId, replyTo, quickId, text } = body as Record<string, string | undefined>;
  const present = [stickerId, emojiId, quickId, text].filter((x) => x !== undefined).length;
  if (present !== 1) return fail('send exactly one of sticker, emoji, quick chat or text');
  if (replyTo !== undefined && emojiId === undefined) return fail('replyTo goes with an emoji');
  if (replyTo !== undefined && replyTo.length > 80) return fail('bad replyTo');

  if (ctx.thread === 'event') {
    if (stickerId === undefined) return fail('only stickers and cheers in the event thread');
    if (!isStickerId(stickerId) && !isEventCheerId(stickerId)) return fail('unknown sticker');
    return { ok: true, message: { stickerId } };
  }

  // to-my-receiver: I am the Santa. Quick chats and short custom text only.
  if (ctx.thread === 'to-my-receiver') {
    if (quickId !== undefined) {
      if (!isQuickChatId(quickId)) return fail('unknown quick chat');
      return ok({ quickId }, 'SANTA');
    }
    if (text !== undefined) {
      const clean = validateCustomText(text);
      if (clean === null) return fail('that text is not allowed');
      return ok({ text: clean }, 'SANTA');
    }
    return fail('a Santa can only send quick chats or short text');
  }

  // to-my-santa: I am the receiver. Stickers, emojis and reactions only.
  if (stickerId !== undefined) {
    if (!isStickerId(stickerId)) return fail('unknown sticker');
    return ok({ stickerId }, 'RECEIVER');
  }
  if (emojiId !== undefined) {
    if (!isEmojiId(emojiId)) return fail('unknown emoji');
    return ok(replyTo !== undefined ? { emojiId, replyTo } : { emojiId }, 'RECEIVER');
  }
  return fail('a receiver can only send stickers, emojis and reactions');
}

function ok(message: ValidMessage, fromRole: MessageRole): MessageCheck {
  return { ok: true, message, fromRole };
}

/** Throws INVALID_MESSAGE (HTTP 400). The error text is generic on purpose. */
export function assertValidMessage(
  input: unknown,
  ctx: MessageContext,
): { message: ValidMessage; fromRole?: MessageRole } {
  const check = validateMessage(input, ctx);
  if (!check.ok) throw new AppError('INVALID_MESSAGE', 'That message is not allowed.');
  return check.fromRole
    ? { message: check.message, fromRole: check.fromRole }
    : { message: check.message };
}

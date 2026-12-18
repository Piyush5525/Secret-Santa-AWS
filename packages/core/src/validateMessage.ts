import {
  AppError,
  answerBelongsToQuestion,
  findQuestion,
  isEventCheerId,
  isStickerId,
  type MessageRole,
  type ThreadKind,
} from '@sss/shared';

export interface ValidMessage {
  questionId?: string;
  answerId?: string;
  stickerId?: string;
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
  /** Question ids already asked in this private thread (a receiver may only answer these). */
  askedQuestionIds?: Iterable<string>;
}

const ALLOWED_KEYS = new Set(['questionId', 'answerId', 'stickerId']);
const fail = (reason: string): MessageCheck => ({ ok: false, reason });

/**
 * 7.8 Accept exactly one of: (questionId), (questionId + answerId of that question), (stickerId).
 * Anything else is rejected. Who may send what:
 *  - Santa in to-my-receiver: questions and stickers.
 *  - Receiver in to-my-santa: answers (to a question asked in that thread) and stickers.
 *  - event thread: stickers and the fixed event cheers.
 */
export function validateMessage(input: unknown, ctx: MessageContext): MessageCheck {
  if (typeof input !== 'object' || input === null || Array.isArray(input)) {
    return fail('body must be an object');
  }
  const body = input as Record<string, unknown>;
  for (const key of Object.keys(body)) {
    if (!ALLOWED_KEYS.has(key)) return fail(`unknown field: ${key}`);
  }
  for (const key of Object.keys(body)) {
    if (typeof body[key] !== 'string' || body[key] === '') return fail(`${key} must be a string`);
  }
  const questionId = body.questionId as string | undefined;
  const answerId = body.answerId as string | undefined;
  const stickerId = body.stickerId as string | undefined;

  // Shape: exactly one of the three allowed combinations.
  if (stickerId !== undefined) {
    if (questionId !== undefined || answerId !== undefined) return fail('a sticker is sent alone');
  } else if (questionId === undefined) {
    return fail('send a questionId, an answer, or a stickerId');
  } else if (!findQuestion(questionId)) {
    return fail('unknown questionId');
  } else if (answerId !== undefined && !answerBelongsToQuestion(questionId, answerId)) {
    return fail('answer does not belong to that question');
  }

  const isAnswer = answerId !== undefined;

  if (ctx.thread === 'event') {
    if (stickerId === undefined) return fail('only stickers and cheers in the event thread');
    if (!isStickerId(stickerId) && !isEventCheerId(stickerId)) return fail('unknown sticker');
    return { ok: true, message: { stickerId } };
  }

  if (stickerId !== undefined && !isStickerId(stickerId)) return fail('unknown sticker');

  if (ctx.thread === 'to-my-receiver') {
    if (isAnswer) return fail('a Santa can only ask questions or send stickers');
    return ok(stickerId !== undefined ? { stickerId } : { questionId: questionId! }, 'SANTA');
  }

  // to-my-santa: the receiver
  if (questionId !== undefined && !isAnswer)
    return fail('a receiver can only answer or send stickers');
  if (isAnswer) {
    const asked = new Set(ctx.askedQuestionIds ?? []);
    if (!asked.has(questionId!)) return fail('that question was not asked in this thread');
    return ok({ questionId: questionId!, answerId: answerId! }, 'RECEIVER');
  }
  return ok({ stickerId: stickerId! }, 'RECEIVER');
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

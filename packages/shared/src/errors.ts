export const ERROR_CODES = [
  'UNAUTHORIZED',
  'FORBIDDEN',
  'NOT_FOUND',
  'VALIDATION_ERROR',
  'INVALID_INVITE',
  'ALREADY_MEMBER',
  'PROFILE_INCOMPLETE',
  'DRAW_IMPOSSIBLE',
  'ALREADY_DRAWN',
  'NOT_DRAWN',
  'TOO_FEW_MEMBERS',
  'PRODUCT_NOT_ALLOWED',
  'OVER_BUDGET',
  'ALREADY_ORDERED',
  'ORDER_LOCKED',
  'INVALID_MESSAGE',
  'REPAIR_REQUIRES_REDRAW',
  // Added in Stage 5 (not in the original list): login-code cooldown and a generic server error.
  'RATE_LIMITED',
  'INTERNAL_ERROR',
  // Added with the unboxing reaction feature.
  'NOT_DELIVERED',
  'ALREADY_REACTED',
  // Added with the "Guess your Santa" reveal game.
  'ALREADY_GUESSED',
  'ALREADY_REVEALED',
] as const;

export type ErrorCode = (typeof ERROR_CODES)[number];

export const ERROR_HTTP_STATUS: Record<ErrorCode, number> = {
  UNAUTHORIZED: 401,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  VALIDATION_ERROR: 400,
  INVALID_INVITE: 404,
  ALREADY_MEMBER: 409,
  PROFILE_INCOMPLETE: 409,
  DRAW_IMPOSSIBLE: 422,
  ALREADY_DRAWN: 409,
  NOT_DRAWN: 409,
  TOO_FEW_MEMBERS: 409,
  PRODUCT_NOT_ALLOWED: 422,
  OVER_BUDGET: 422,
  ALREADY_ORDERED: 409,
  ORDER_LOCKED: 409,
  INVALID_MESSAGE: 400,
  REPAIR_REQUIRES_REDRAW: 409,
  RATE_LIMITED: 429,
  INTERNAL_ERROR: 500,
  NOT_DELIVERED: 409,
  ALREADY_REACTED: 409,
  ALREADY_GUESSED: 409,
  ALREADY_REVEALED: 409,
};

export const MIN_MEMBERS = 3;

/** Thrown by handlers and core code; the local server and Lambda wrapper turn it into JSON. */
export class AppError extends Error {
  readonly code: ErrorCode;
  readonly status: number;
  readonly details?: unknown;

  constructor(code: ErrorCode, message?: string, details?: unknown) {
    super(message ?? code);
    this.name = 'AppError';
    this.code = code;
    this.status = ERROR_HTTP_STATUS[code];
    this.details = details;
  }
}

export interface ErrorBody {
  error: { code: ErrorCode; message: string; details?: unknown };
}

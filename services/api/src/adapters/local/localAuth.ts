import { createHmac, randomInt, timingSafeEqual } from 'node:crypto';
import { AppError, isOtpCode, normalizeEmail } from '@sss/shared';
import type { AuthProvider, Session, TokenClaims } from '../../ports/auth';
import type { Mailer } from '../../ports/mailer';
import { signToken, verifySignedToken } from './token';
import { otpEmailHtml, otpEmailSubject, otpEmailText } from '../../services/otpEmail';

/**
 * The user id of an email: HMAC(TOKEN_SECRET, email), shaped like a UUID. Stable across restarts,
 * so no user table is needed. The demo seed uses it to create members for emails that will log in
 * later. NOTE: changing TOKEN_SECRET changes every user id, which orphans their existing data.
 */
export function localUserId(secret: string, email: string): string {
  const b = createHmac('sha256', secret).update(`user:${email}`).digest().subarray(0, 16);
  b[6] = (b[6]! & 0x0f) | 0x40;
  b[8] = (b[8]! & 0x3f) | 0x80;
  const h = b.toString('hex');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

export const OTP_TTL_MS = 5 * 60 * 1000;
export const OTP_MAX_ATTEMPTS = 5;
export const TOKEN_TTL_SECONDS = 12 * 60 * 60;

export interface LocalAuthOptions {
  /** HMAC secret for tokens and code hashes (env TOKEN_SECRET). */
  secret: string;
  /** Emails that get the "ops" group. */
  opsEmails: readonly string[];
  mailer: Mailer;
  /** Injectable clock and code generator so tests are deterministic. */
  now?: () => number;
  generateCode?: () => string;
}

interface PendingOtp {
  codeHash: Buffer;
  expiresAt: number;
  attempts: number;
}

const generate = () => String(randomInt(0, 1_000_000)).padStart(6, '0');

/**
 * Local passwordless login: a 6-digit code sent through the Mailer (printed in the terminal),
 * valid 5 minutes, 5 tries, then a signed 12-hour token. Codes live in memory only, so a server
 * restart simply means asking for a new code. Tokens are stateless and survive restarts.
 */
export class LocalAuthProvider implements AuthProvider {
  private readonly pending = new Map<string, PendingOtp>();
  private readonly ops: Set<string>;
  private readonly now: () => number;
  private readonly generateCode: () => string;

  constructor(private readonly opts: LocalAuthOptions) {
    this.ops = new Set(opts.opsEmails.map((e) => e.trim().toLowerCase()));
    this.now = opts.now ?? Date.now;
    this.generateCode = opts.generateCode ?? generate;
  }

  async startOtp(emailInput: string): Promise<void> {
    const email = this.requireEmail(emailInput);
    this.dropExpired();
    const code = this.generateCode();
    // A new code replaces any earlier one and resets the attempt counter.
    this.pending.set(email, {
      codeHash: this.hash(email, code),
      expiresAt: this.now() + OTP_TTL_MS,
      attempts: 0,
    });
    await this.opts.mailer.send({
      to: email,
      subject: otpEmailSubject(code),
      text: code,
      html: otpEmailHtml(code, OTP_TTL_MS / 60_000),
      plainText: otpEmailText(code, OTP_TTL_MS / 60_000),
      kind: 'OTP',
    });
  }

  async verifyOtp(emailInput: string, code: string): Promise<Session> {
    const email = this.requireEmail(emailInput);
    if (!isOtpCode(code)) throw new AppError('VALIDATION_ERROR', 'The code is 6 digits.');

    const entry = this.pending.get(email);
    if (!entry || this.now() >= entry.expiresAt) {
      this.pending.delete(email);
      throw this.wrongCode();
    }

    entry.attempts += 1;
    const matches = timingSafeEqual(entry.codeHash, this.hash(email, code));
    if (!matches) {
      if (entry.attempts >= OTP_MAX_ATTEMPTS) this.pending.delete(email); // must ask for a new code
      throw this.wrongCode();
    }

    this.pending.delete(email); // a code works once
    return this.issueSession(email);
  }

  async verifyToken(token: string): Promise<TokenClaims> {
    const payload = verifySignedToken(this.opts.secret, token, this.now());
    return { userId: payload.sub, email: payload.email, groups: payload.groups };
  }

  /* ----------------------------------------------------------------------- */

  private issueSession(email: string): Session {
    const iat = Math.floor(this.now() / 1000);
    const exp = iat + TOKEN_TTL_SECONDS;
    const token = signToken(this.opts.secret, {
      v: 1,
      sub: this.userIdFor(email),
      email,
      groups: this.ops.has(email) ? ['ops'] : [],
      iat,
      exp,
    });
    return { token, expiresAt: new Date(exp * 1000).toISOString() };
  }

  /**
   * A stable id per email, derived with the secret so it can be rebuilt after a restart and
   * cannot be guessed from the email. Formatted like a UUID (a Cognito `sub` will replace it).
   */
  private userIdFor(email: string): string {
    return localUserId(this.opts.secret, email);
  }

  private hash(email: string, code: string): Buffer {
    return createHmac('sha256', this.opts.secret).update(`otp:${email}:${code}`).digest();
  }

  private requireEmail(input: string): string {
    const email = normalizeEmail(input);
    if (!email) throw new AppError('VALIDATION_ERROR', 'Please enter a valid email address.');
    return email;
  }

  /** One message for every wrong, expired, used or locked-out code, so nothing leaks. */
  private wrongCode(): AppError {
    return new AppError('UNAUTHORIZED', 'That code is not valid. Please ask for a new one.');
  }

  private dropExpired(): void {
    const now = this.now();
    for (const [email, entry] of this.pending)
      if (now >= entry.expiresAt) this.pending.delete(email);
  }
}

import { createHmac, timingSafeEqual } from 'node:crypto';
import { AppError } from '@sss/shared';

/** Session tokens: base64url(payload) + "." + base64url(HMAC-SHA256). No JWT library. */
export interface TokenPayload {
  v: 1;
  sub: string; // userId
  email: string;
  groups: string[];
  iat: number; // seconds since epoch
  exp: number;
}

const b64 = (buf: Buffer | string) => Buffer.from(buf).toString('base64url');

function sign(secret: string, body: string): Buffer {
  return createHmac('sha256', secret).update(body).digest();
}

export function signToken(secret: string, payload: TokenPayload): string {
  const body = b64(JSON.stringify(payload));
  return `${body}.${b64(sign(secret, body))}`;
}

const unauthorized = () => new AppError('UNAUTHORIZED', 'Please log in again.');

/** Checks the signature (in constant time) and the expiry. Throws UNAUTHORIZED otherwise. */
export function verifySignedToken(secret: string, token: string, nowMs: number): TokenPayload {
  if (typeof token !== 'string' || token.length > 4096) throw unauthorized();
  const parts = token.split('.');
  if (parts.length !== 2) throw unauthorized();
  const [body, signature] = parts as [string, string];

  const expected = sign(secret, body);
  const given = Buffer.from(signature, 'base64url');
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) throw unauthorized();

  let payload: TokenPayload;
  try {
    payload = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as TokenPayload;
  } catch {
    throw unauthorized();
  }
  const valid =
    payload?.v === 1 &&
    typeof payload.sub === 'string' &&
    typeof payload.email === 'string' &&
    Array.isArray(payload.groups) &&
    typeof payload.exp === 'number';
  if (!valid || nowMs >= payload.exp * 1000) throw unauthorized();
  return payload;
}

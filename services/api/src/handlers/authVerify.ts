import { AppError } from '@sss/shared';
import { bodyObject, ok } from '../http';
import { publicRoute } from '../route';

/** POST /auth/verify: exchanges email + code for a token. */
export const authVerify = publicRoute('authVerify', async ({ ctx, body }) => {
  const { email, code } = bodyObject(body);
  if (typeof email !== 'string' || typeof code !== 'string') {
    throw new AppError('VALIDATION_ERROR', 'Send your email and the 6-digit code.');
  }
  const session = await ctx.auth.verifyOtp(email, code);
  return ok({ token: session.token, expiresAt: session.expiresAt });
});

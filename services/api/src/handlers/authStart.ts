import { AppError, normalizeEmail } from '@sss/shared';
import { bodyObject, ok } from '../http';
import { publicRoute } from '../route';

/** POST /auth/start: sends a login code. One request per email every 30 seconds. */
export const authStart = publicRoute('authStart', async ({ ctx, body }) => {
  const email = normalizeEmail(bodyObject(body).email);
  if (!email) throw new AppError('VALIDATION_ERROR', 'Please enter a valid email address.');

  const wait = ctx.authStartCooldown.take(email, ctx.now().getTime());
  if (wait > 0) {
    throw new AppError(
      'RATE_LIMITED',
      `Please wait ${wait} seconds before asking for another code.`,
      {
        retryAfterSeconds: wait,
      },
    );
  }
  await ctx.auth.startOtp(email);
  return ok({ ok: true });
});

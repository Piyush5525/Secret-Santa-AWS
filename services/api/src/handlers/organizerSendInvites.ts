import { AppError, normalizeEmail } from '@sss/shared';
import { bodyObject, ok } from '../http';
import { userRoute } from '../route';
import { param, requireOrganizer } from '../services/access';

export const MAX_INVITES_PER_REQUEST = 20;

/** POST /events/:id/organizer/invites: emails the invite link to each address. */
export const organizerSendInvites = userRoute(
  'organizerSendInvites',
  async ({ ctx, user, params, body }) => {
    const { event } = await requireOrganizer(ctx, user, param(params, 'id'));
    const raw = bodyObject(body).emails;
    if (!Array.isArray(raw) || raw.length === 0) {
      throw new AppError('VALIDATION_ERROR', 'Add at least one email address.');
    }
    if (raw.length > MAX_INVITES_PER_REQUEST) {
      throw new AppError(
        'VALIDATION_ERROR',
        `You can invite up to ${MAX_INVITES_PER_REQUEST} people at a time.`,
      );
    }

    const sent: string[] = [];
    const invalid: string[] = [];
    const failed: string[] = [];
    const seen = new Set<string>();
    const link = `${ctx.config.webOrigin}/?invite=${event.inviteCode}`;

    for (const item of raw) {
      const email = normalizeEmail(item);
      if (!email) {
        invalid.push(String(item).slice(0, 80));
        continue;
      }
      if (seen.has(email)) continue;
      seen.add(email);
      try {
        await ctx.mailer.send({
          to: email,
          subject: `You're invited to "${event.name}" on Secret Santa, Sorted`,
          text:
            `You have been invited to join the Secret Santa circle "${event.name}".\n\n` +
            `Budget: ₹${event.budgetInr}\nGift day: ${event.giftDay}\n\n` +
            `Join here: ${link}\nOr enter the room code: ${event.inviteCode}\n`,
          kind: 'GENERAL',
        });
        sent.push(email);
      } catch {
        failed.push(email);
      }
    }
    return ok({ sent, invalid, failed });
  },
);

import { generateNickname } from '@sss/core';
import { AppError, validateCreateEvent, type EventRecord, type MemberRecord } from '@sss/shared';
import { created } from '../http';
import { RepoConflict } from '../ports/repository';
import { userRoute } from '../route';
import { todayInIndia } from '../services/dates';

/** POST /events: creates an event; the creator becomes the organizer, with a nickname. */
export const createEvent = userRoute('createEvent', async ({ ctx, user, body }) => {
  const input = validateCreateEvent(body, todayInIndia(ctx.now()));

  const eventId = ctx.newId();
  const memberId = ctx.newId();
  const base = {
    eventId,
    name: input.name,
    budgetInr: input.budgetInr,
    giftDay: input.giftDay,
    orderBy: null,
    status: 'OPEN' as const,
    organizerMemberId: memberId,
    createdAt: ctx.now().toISOString(),
  };
  const organizer: MemberRecord = {
    eventId,
    memberId,
    userId: user.userId,
    nickname: generateNickname(new Set(), ctx.random),
    status: 'ACTIVE',
    profileDone: false,
    role: 'ORGANIZER',
  };

  // The invite code must be unique; on the rare clash, try another one.
  for (let attempt = 0; attempt < 5; attempt++) {
    const event: EventRecord = { ...base, inviteCode: ctx.newInviteCode() };
    try {
      await ctx.repo.createEvent(event, organizer);
      return created({
        eventId,
        inviteCode: event.inviteCode,
        inviteUrl: `${ctx.config.webOrigin}/?invite=${event.inviteCode}`,
      });
    } catch (err) {
      if (!(err instanceof RepoConflict && err.reason === 'INVITE_TAKEN')) throw err;
    }
  }
  throw new AppError('INTERNAL_ERROR', 'Could not create an invite code. Please try again.');
});

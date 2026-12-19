import { generateNickname } from '@sss/core';
import { AppError, type MemberRecord } from '@sss/shared';
import { ok } from '../http';
import { RepoConflict } from '../ports/repository';
import { userRoute } from '../route';
import { param } from '../services/access';

export const MAX_MEMBERS = 100;

/** POST /invites/:code/join: join as a member and get a random festive nickname. */
export const joinEvent = userRoute('joinEvent', async ({ ctx, user, params }) => {
  const code = param(params, 'code').toUpperCase();
  const eventId = await ctx.repo.getEventIdByInvite(code);
  const event = eventId ? await ctx.repo.getEvent(eventId) : null;
  if (!event) throw new AppError('INVALID_INVITE', 'This invite link is not valid.');

  if (await ctx.repo.getMembership(user.userId, event.eventId)) {
    throw new AppError('ALREADY_MEMBER', 'You are already in this event.');
  }
  if (event.status !== 'OPEN') {
    throw new AppError('ALREADY_DRAWN', 'The draw has already happened, so no one can join now.');
  }
  const members = await ctx.repo.listMembers(event.eventId);
  if (members.length >= MAX_MEMBERS) {
    throw new AppError('VALIDATION_ERROR', 'This event is full.');
  }

  // Nicknames stay unique in the event, even those of people who left.
  const nickname = generateNickname(new Set(members.map((m) => m.nickname)), ctx.random);
  const member: MemberRecord = {
    eventId: event.eventId,
    memberId: ctx.newId(),
    userId: user.userId,
    nickname,
    status: 'ACTIVE',
    profileDone: false,
    role: 'MEMBER',
  };
  try {
    await ctx.repo.addMember(member);
  } catch (err) {
    if (err instanceof RepoConflict && err.reason === 'ALREADY_MEMBER') {
      throw new AppError('ALREADY_MEMBER', 'You are already in this event.');
    }
    throw err;
  }
  return ok({ eventId: event.eventId, memberId: member.memberId, nickname });
});

import {
  AppError,
  type AssignmentRecord,
  type EventRecord,
  type MemberRecord,
  type Preferences,
} from '@sss/shared';
import type { ReceiverProfile } from '@sss/core';
import type { Context } from '../context';
import { isDrawn } from './access';

export interface MyReceiver {
  assignment: AssignmentRecord;
  receiver: MemberRecord;
  prefs: Preferences;
  wishlistIds: string[];
  /** The receiver's tastes in the shape the core logic uses. */
  profile: ReceiverProfile;
}

/**
 * Loads the person `me` is gifting. Only the Santa's own handlers call this, and the result is
 * mapped through a DTO that keeps just the nickname and tastes.
 */
export async function loadMyReceiver(
  ctx: Context,
  event: EventRecord,
  me: MemberRecord,
): Promise<MyReceiver> {
  if (!isDrawn(event)) throw new AppError('NOT_DRAWN', 'The draw has not happened yet.');
  const assignment = await ctx.repo.getAssignmentByGiver(event.eventId, me.memberId);
  if (!assignment) throw new AppError('NOT_DRAWN', 'You have no match right now.');
  const receiver = await ctx.repo.getMember(event.eventId, assignment.receiverId);
  if (!receiver || receiver.status !== 'ACTIVE')
    throw new AppError('NOT_FOUND', 'Your match is not available.');

  const [prefs, wishlistIds] = await Promise.all([
    ctx.repo.getPreferences(receiver.memberId),
    ctx.repo.getWishlist(receiver.memberId),
  ]);
  if (!prefs)
    throw new AppError('PROFILE_INCOMPLETE', 'Your match has not finished their profile.');
  return {
    assignment,
    receiver,
    prefs,
    wishlistIds,
    profile: {
      likes: prefs.likes,
      dislikes: prefs.dislikes,
      interestTags: prefs.interestTags,
      wishlistIds,
    },
  };
}

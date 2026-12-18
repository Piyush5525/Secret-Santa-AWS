import type { MemberRecord } from '@sss/shared';
import type { Context } from '../context';

export const NO_PROFILE_NAME = 'A member without a profile yet';

/**
 * memberId -> real name, for the organizer's screens only (members list, rules, draw messages).
 * Members who have not filled in their profile have no name yet.
 */
export async function loadRealNames(
  ctx: Context,
  members: readonly MemberRecord[],
): Promise<Map<string, string | null>> {
  const entries = await Promise.all(
    members.map(
      async (m) =>
        [m.memberId, (await ctx.repo.getPrivateInfo(m.memberId))?.realName ?? null] as const,
    ),
  );
  return new Map(entries);
}

import { toProfileDto } from '../dto/member';
import { ok } from '../http';
import { userRoute } from '../route';
import { param, requireMember } from '../services/access';

/** GET /events/:id/me/profile: my own profile (never anyone else's). */
export const getProfile = userRoute('getProfile', async ({ ctx, user, params }) => {
  const { member } = await requireMember(ctx, user, param(params, 'id'));
  const [info, prefs, wishlist] = await Promise.all([
    ctx.repo.getPrivateInfo(member.memberId),
    ctx.repo.getPreferences(member.memberId),
    ctx.repo.getWishlist(member.memberId),
  ]);
  return ok(toProfileDto(info, prefs, wishlist));
});

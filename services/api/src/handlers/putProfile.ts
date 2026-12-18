import {
  AppError,
  validateProfile,
  type EventRecord,
  type MemberRecord,
  type PrivateInfo,
  type ProfileDto,
} from '@sss/shared';
import type { Context } from '../context';
import { toProfileDto } from '../dto/member';
import { bodyObject, ok } from '../http';
import { RepoConflict } from '../ports/repository';
import { userRoute } from '../route';
import { param, requireMember } from '../services/access';

/**
 * PUT /events/:id/me/profile: my real details and tastes.
 * Before the draw everything can change. After the draw the name, city, state and tastes are
 * locked; address, pincode and phone stay editable until a gift to me has SHIPPED, so a delivery
 * mistake can still be fixed.
 */
export const putProfile = userRoute('putProfile', async ({ ctx, user, params, body }) => {
  const { event, member } = await requireMember(ctx, user, param(params, 'id'));

  if (event.status === 'OPEN') {
    const { info, prefs } = validateProfile(body);
    await ctx.repo.saveProfile(event.eventId, member.memberId, info, prefs);
    const wishlist = await ctx.repo.getWishlist(member.memberId);
    return ok(toProfileDto(info, prefs, wishlist));
  }
  return ok(await editDeliveryDetails(ctx, event, member, body));
});

/** The fields that cannot change once the draw has happened. */
const LOCKED = ['realName', 'city', 'state', 'likes', 'dislikes', 'interestTags'] as const;

const same = (a: unknown, b: unknown): boolean => {
  const norm = (v: unknown) =>
    Array.isArray(v) ? JSON.stringify([...v].sort()) : JSON.stringify(v);
  return norm(a) === norm(b);
};

async function editDeliveryDetails(
  ctx: Context,
  event: EventRecord,
  member: MemberRecord,
  body: unknown,
): Promise<ProfileDto> {
  const sent = bodyObject(body);
  const [info, prefs] = await Promise.all([
    ctx.repo.getPrivateInfo(member.memberId),
    ctx.repo.getPreferences(member.memberId),
  ]);
  if (!info || !prefs) throw new AppError('PROFILE_INCOMPLETE', 'Your profile is not complete.');

  // A full profile may be sent back unchanged, but a changed locked field is refused.
  const stored: Record<string, unknown> = { ...info, ...prefs };
  const changed = LOCKED.filter((f) => sent[f] !== undefined && !same(sent[f], stored[f]));
  if (changed.length > 0) {
    throw new AppError(
      'ALREADY_DRAWN',
      'Your name, city and tastes are locked once the draw has happened. Only address, pincode and phone can change.',
      { fields: Object.fromEntries(changed.map((f) => [f, 'Locked after the draw.'])) },
    );
  }

  // Re-use the normal validation on the merged profile, so the new values are checked the same way.
  const { info: next } = validateProfile({
    ...stored,
    address: sent.address ?? info.address,
    pincode: sent.pincode ?? info.pincode,
    phone: sent.phone ?? info.phone,
  });
  const merged: PrivateInfo = {
    ...info,
    address: next.address,
    pincode: next.pincode,
    phone: next.phone,
  };

  // Once a gift to me has shipped, the address can no longer change.
  const incoming = await ctx.repo.getOrderByReceiver(event.eventId, member.memberId);
  if (incoming && (incoming.status === 'SHIPPED' || incoming.status === 'DELIVERED')) {
    throw new AppError(
      'ORDER_LOCKED',
      'A gift to you has already shipped, so the address can no longer change.',
    );
  }
  try {
    await ctx.repo.saveDeliveryDetails(member.memberId, merged, incoming ? incoming.orderId : null);
  } catch (err) {
    if (err instanceof RepoConflict && err.reason === 'STATUS_CHANGED') {
      throw new AppError(
        'ORDER_LOCKED',
        'A gift to you just shipped, so the address can no longer change.',
      );
    }
    throw err;
  }
  const wishlist = await ctx.repo.getWishlist(member.memberId);
  return toProfileDto(merged, prefs, wishlist);
}

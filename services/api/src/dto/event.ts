import type { EventDto, EventRecord, MemberRecord, MyEventDto } from '@sss/shared';

export function toEventDto(event: EventRecord, memberCount: number): EventDto {
  return {
    eventId: event.eventId,
    name: event.name,
    budgetInr: event.budgetInr,
    giftDay: event.giftDay,
    orderBy: event.orderBy ?? null,
    status: event.status,
    memberCount,
  };
}

/** The caller's own role and nickname in an event. */
export function toMyEventDto(event: EventRecord, me: MemberRecord): MyEventDto {
  return {
    eventId: event.eventId,
    name: event.name,
    role: me.role,
    nickname: me.nickname,
    status: event.status,
  };
}

/** What anyone with the invite link may see. */
export function toInvitePreview(event: EventRecord) {
  return { eventName: event.name, budgetInr: event.budgetInr, giftDay: event.giftDay };
}

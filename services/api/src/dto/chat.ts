import type { MessageDto, MessageRecord, NotificationDto, NotificationRecord } from '@sss/shared';
import { todayInIndia } from '../services/dates';

/**
 * The day (India time) of an ISO time. Every time that reaches a person is rounded to the day:
 * exact times would let a receiver line up "my gift is on its way" with something their Santa did
 * at that moment (an order, a chat message), and so work out who their Santa is.
 */
export const dayOf = (iso: string): string => todayInIndia(new Date(iso));

/**
 * Message fields only. A private-thread message carries a role (SANTA or RECEIVER), never an id,
 * and only the day it was sent. The list order tells the sequence.
 */
export function toMessageDto(m: MessageRecord): MessageDto {
  const dto: MessageDto = { msgId: m.msgId, date: dayOf(m.at), fromRole: m.fromRole };
  if (m.stickerId !== undefined) dto.stickerId = m.stickerId;
  if (m.emojiId !== undefined) dto.emojiId = m.emojiId;
  if (m.replyTo !== undefined) dto.replyTo = m.replyTo;
  if (m.quickId !== undefined) dto.quickId = m.quickId;
  if (m.text !== undefined) dto.text = m.text;
  return dto;
}

export function toNotificationDto(n: NotificationRecord, eventId: string): NotificationDto {
  return {
    notifId: n.notifId,
    eventId,
    date: dayOf(n.at),
    type: n.type,
    text: n.text,
    read: n.read,
  };
}

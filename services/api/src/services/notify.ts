import type { NotificationRecord, NotificationType } from '@sss/shared';
import type { Context } from '../context';
import type { MessageContext, MessageKind } from '../ports/messageWriter';

export const TYPE_OF: Record<MessageKind, NotificationType> = {
  PROFILE_REMINDER: 'PROFILE_REMINDER',
  MATCH_READY: 'MATCH_READY',
  ORDER_REMINDER: 'ORDER_REMINDER',
  GIFT_ON_ITS_WAY: 'GIFT_ON_ITS_WAY',
  GIFT_ARRIVED: 'GIFT_ARRIVED',
  COUNTDOWN: 'COUNTDOWN',
  MATCH_CHANGED: 'MATCH_CHANGED',
  GIVER_FREED: 'MATCH_CHANGED',
  GIFT_RESENT: 'ORDER_UPDATE',
  ORDER_PACKED: 'ORDER_UPDATE',
  ORDER_SHIPPED: 'ORDER_UPDATE',
  ORDER_DELIVERED: 'ORDER_UPDATE',
  GIFT_SHIPPED: 'ORDER_UPDATE',
  GIFT_REACTION: 'GIFT_REACTION',
  GIFT_REVIEW: 'GIFT_REVIEW',
  CHAT_FROM_SANTA: 'CHAT_MESSAGE',
  CHAT_FROM_RECEIVER: 'CHAT_MESSAGE',
};

/** Builds one notification with festive text from the MessageWriter. Nothing is stored yet. */
export async function buildNotification(
  ctx: Context,
  memberId: string,
  kind: MessageKind,
  context?: MessageContext,
): Promise<NotificationRecord> {
  return {
    memberId,
    notifId: ctx.newId(),
    at: ctx.now().toISOString(),
    type: TYPE_OF[kind],
    text: await ctx.messageWriter.write(kind, context),
    read: false,
  };
}

export async function notify(
  ctx: Context,
  memberId: string,
  kind: MessageKind,
  context?: MessageContext,
): Promise<void> {
  await ctx.repo.addNotification(await buildNotification(ctx, memberId, kind, context));
}

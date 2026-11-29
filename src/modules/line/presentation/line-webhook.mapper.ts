import type { InboundEvent } from '../application/inbound-event.js';
import type {
  LineTextMessage,
  LineWebhookBody,
  LineWebhookEvent,
} from './line-webhook.dto.js';

/**
 * Anti-Corruption Layer：LINE webhook body → 內部 InboundEvent。
 * 忽略：非群組來源、standby 模式、非文字訊息、不認得的事件類型。
 * mention 只留下被 mention 的人的 userId（見 `toMentionedUserIds`）。
 */
export function toInboundEvents(body: LineWebhookBody): InboundEvent[] {
  return body.events.flatMap((event) => {
    const mapped = toInboundEvent(event);
    return mapped ? [mapped] : [];
  });
}

function toInboundEvent(event: LineWebhookEvent): InboundEvent | null {
  if (event.mode !== 'active' || event.source.type !== 'group') {
    return null;
  }

  const base = {
    eventId: event.webhookEventId,
    isRedelivery: event.deliveryContext.isRedelivery,
    occurredAt: new Date(event.timestamp),
    groupId: event.source.groupId,
  };

  // 型別只列出認得的事件，但執行時 LINE 會送更多種類，所以 default 必須存在
  switch (event.type) {
    case 'message':
      if (event.message.type !== 'text') {
        return null;
      }
      return {
        ...base,
        kind: 'text-message',
        replyToken: event.replyToken,
        userId: event.source.userId ?? null,
        text: event.message.text,
        mentionedUserIds: toMentionedUserIds(event.message),
      };
    case 'join':
      return { ...base, kind: 'bot-joined', replyToken: event.replyToken };
    case 'leave':
      return { ...base, kind: 'bot-left' };
    default:
      return null;
  }
}

/**
 * 只留「mention 到某個人」的 userId，照 mention 的順序。
 * 濾掉：`@All`（沒有 userId）、bot 自己（`isSelf`）、沒同意提供個人資料的人（沒有 userId）。
 */
function toMentionedUserIds(message: LineTextMessage): string[] {
  const mentionees = message.mention?.mentionees ?? [];

  return mentionees.flatMap((mentionee) =>
    mentionee.type === 'user' && !mentionee.isSelf && mentionee.userId
      ? [mentionee.userId]
      : [],
  );
}

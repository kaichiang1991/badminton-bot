import type { InboundEvent } from '../application/inbound-event.js';
import type { LineWebhookBody, LineWebhookEvent } from './line-webhook.dto.js';

/**
 * Anti-Corruption Layer：LINE webhook body → 內部 InboundEvent。
 * 忽略：非群組來源、standby 模式、非文字訊息、不認得的事件類型。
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
      };
    case 'join':
      return { ...base, kind: 'bot-joined', replyToken: event.replyToken };
    case 'leave':
      return { ...base, kind: 'bot-left' };
    default:
      return null;
  }
}

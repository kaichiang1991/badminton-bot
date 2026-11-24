/**
 * line context 內部的事件模型：已經去掉 LINE 的 JSON 形狀，只留下 use case 需要的資訊。
 * 只處理群組來源的事件；一對一聊天、多人聊天室（room）在 mapper 就被過濾掉。
 */
export type InboundEvent = TextMessageReceived | BotJoinedGroup | BotLeftGroup;

interface InboundEventBase {
  /** LINE 的 webhookEventId，用來去重 */
  eventId: string;
  /** LINE 是否標記為重送（去重時參考用） */
  isRedelivery: boolean;
  occurredAt: Date;
  groupId: string;
}

export interface TextMessageReceived extends InboundEventBase {
  kind: 'text-message';
  replyToken: string;
  /** 使用者沒同意提供時為 null */
  userId: string | null;
  text: string;
}

export interface BotJoinedGroup extends InboundEventBase {
  kind: 'bot-joined';
  replyToken: string;
}

export interface BotLeftGroup extends InboundEventBase {
  kind: 'bot-left';
}

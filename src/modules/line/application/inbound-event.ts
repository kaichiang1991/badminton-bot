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
  /**
   * 訊息裡 mention 到的人的 LINE userId，照 mention 的順序；沒有 mention 是空陣列。
   * 已濾掉 bot 自己、`@All`、拿不到 userId 的人；同一個人被 mention 兩次會出現兩次。
   */
  mentionedUserIds: string[];
}

export interface BotJoinedGroup extends InboundEventBase {
  kind: 'bot-joined';
  replyToken: string;
}

export interface BotLeftGroup extends InboundEventBase {
  kind: 'bot-left';
}

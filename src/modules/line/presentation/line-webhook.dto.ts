/**
 * LINE webhook 的 request body（只定義用得到的欄位）。
 * LINE 的資料形狀只出現在 presentation 層，由 mapper 轉成 application 的 InboundEvent。
 *
 * 實際送來的事件類型比這裡多（follow、memberJoined、postback…），
 * mapper 遇到不認得的類型會直接忽略。
 * 參考：https://developers.line.biz/en/reference/messaging-api/#webhook-event-objects
 */
export interface LineWebhookBody {
  /** 收到 webhook 的 bot user ID */
  destination: string;
  /** LINE Console 按「Verify」時會是空陣列 */
  events: LineWebhookEvent[];
}

export type LineWebhookEvent =
  LineMessageEvent | LineJoinEvent | LineLeaveEvent;

export type LineSource =
  | { type: 'user'; userId: string }
  /** 群組裡使用者沒同意時，userId 可能不存在 */
  | { type: 'group'; groupId: string; userId?: string }
  | { type: 'room'; roomId: string; userId?: string };

interface LineEventBase {
  /** 毫秒 */
  timestamp: number;
  source: LineSource;
  /** standby 表示另一個 module channel 有控制權，bot 不該回覆 */
  mode: 'active' | 'standby';
  /** 重送時不變，用來去重 */
  webhookEventId: string;
  deliveryContext: { isRedelivery: boolean };
}

export interface LineMessageEvent extends LineEventBase {
  type: 'message';
  replyToken: string;
  message: LineTextMessage | LineNonTextMessage;
}

/**
 * 訊息裡被 mention 的對象。`index` / `length` 是 `@顯示名稱` 在 `text` 裡的位置（UTF-16 code unit）。
 * 參考：https://developers.line.biz/en/reference/messaging-api/#wh-text
 */
export type LineMentionee = LineUserMentionee | LineAllMentionee;

/** mention 到某個人（`@小明`） */
export interface LineUserMentionee {
  type: 'user';
  index: number;
  length: number;
  /** 被 mention 的人沒同意提供個人資料時不存在 */
  userId?: string;
  /** 被 mention 的是 bot 自己時為 true */
  isSelf?: boolean;
}

/** mention 整個群組（`@All`），沒有 userId */
export interface LineAllMentionee {
  type: 'all';
  index: number;
  length: number;
}

export interface LineTextMessage {
  type: 'text';
  id: string;
  text: string;
  /** 訊息裡沒有 mention 時整個欄位不存在 */
  mention?: { mentionees: LineMentionee[] };
}

export interface LineNonTextMessage {
  type: 'image' | 'video' | 'audio' | 'file' | 'location' | 'sticker';
  id: string;
}

/** bot 被邀進群組，可以 reply */
export interface LineJoinEvent extends LineEventBase {
  type: 'join';
  replyToken: string;
}

/** bot 被移出群組，沒有 replyToken */
export interface LineLeaveEvent extends LineEventBase {
  type: 'leave';
}

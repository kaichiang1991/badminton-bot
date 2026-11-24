/**
 * 送訊息回 LINE 的 port。實作在 infrastructure（LineMessagingClient）。
 * 用 abstract class 而非 interface：interface 編譯後消失，abstract class 可以直接當 Nest 的 DI token。
 */
export abstract class MessageSender {
  abstract reply(replyToken: string, text: string): Promise<void>;
}

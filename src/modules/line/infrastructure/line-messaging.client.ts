import { Inject, Injectable } from '@nestjs/common';
import type { ConfigType } from '@nestjs/config';
import { MessageSender } from '../application/ports/message-sender.js';
import { lineConfig } from '../line.config.js';

export const LINE_REPLY_URL = 'https://api.line.me/v2/bot/message/reply';
const TIMEOUT_MS = 5_000;

export class LineApiError extends Error {
  constructor(
    readonly status: number,
    readonly detail: string,
  ) {
    super(`LINE API responded ${status}: ${detail}`);
    this.name = 'LineApiError';
  }
}

/**
 * MessageSender 的 LINE 實作，直接用 fetch 打 Messaging API。
 * https://developers.line.biz/en/reference/messaging-api/#send-reply-message
 */
@Injectable()
export class LineMessagingClient extends MessageSender {
  constructor(
    @Inject(lineConfig.KEY)
    private readonly config: ConfigType<typeof lineConfig>,
  ) {
    super();
  }

  async reply(replyToken: string, text: string): Promise<void> {
    const response = await fetch(LINE_REPLY_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${this.config.channelAccessToken}`,
      },
      body: JSON.stringify({ replyToken, messages: [{ type: 'text', text }] }),
      // 不讓 LINE 變慢拖住 webhook 回應
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });

    if (!response.ok) {
      const detail = await response.text().catch(() => '');
      throw new LineApiError(response.status, detail);
    }
  }
}

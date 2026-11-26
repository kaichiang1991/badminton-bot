import { MemberProfileFetcher } from '../application/ports/member-profile-fetcher.js';
import { LineApiError } from './line-messaging.client.js';
import { Inject, Injectable } from '@nestjs/common';
import { lineConfig } from '../line.config.js';
import type { ConfigType } from '@nestjs/config';

const LINE_API_BASE = 'https://api.line.me/v2/bot';
const TIMEOUT_MS = 5_000;

@Injectable()
export class MemberProfileFetcherAdapter extends MemberProfileFetcher {
  constructor(
    @Inject(lineConfig.KEY)
    private readonly config: ConfigType<typeof lineConfig>,
  ) {
    super();
  }

  async fetchDisplayName(groupId: string, userId: string): Promise<string> {
    const response = await fetch(
      `${LINE_API_BASE}/v2/bot/group/${groupId}/member/${userId}`,
      {
        headers: {
          Authorization: `Bearer ${this.config.channelAccessToken}`,
        },
        signal: AbortSignal.timeout(TIMEOUT_MS),
      },
    );

    if (!response.ok) {
      const detail = await response.text().catch(() => '');
      throw new LineApiError(response.status, detail);
    }

    const body = (await response.json()) as { displayName?: unknown };
    if (typeof body.displayName !== 'string')
      throw new Error('LINE API response is not a string');

    return body.displayName;
  }
}

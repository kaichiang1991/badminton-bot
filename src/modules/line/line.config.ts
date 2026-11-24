import { registerAs } from '@nestjs/config';

export interface LineConfig {
  channelSecret: string;
  channelAccessToken: string;
}

/**
 * 從環境變數讀 LINE 設定。缺值時直接丟錯，讓 app 啟動失敗，而不是等到第一個 webhook 才炸。
 * 錯誤訊息只列出變數名稱，不印出值。
 */
export function loadLineConfig(env: NodeJS.ProcessEnv): LineConfig {
  const required = ['LINE_CHANNEL_SECRET', 'LINE_CHANNEL_ACCESS_TOKEN'] as const;
  const missing = required.filter((key) => !env[key]);
  if (missing.length > 0) {
    throw new Error(`Missing required env: ${missing.join(', ')}`);
  }
  return {
    channelSecret: env.LINE_CHANNEL_SECRET!,
    channelAccessToken: env.LINE_CHANNEL_ACCESS_TOKEN!,
  };
}

/** 在 LineModule 用 `ConfigModule.forFeature(lineConfig)` 載入，再用 `@Inject(lineConfig.KEY)` 注入。 */
export const lineConfig = registerAs('line', () => loadLineConfig(process.env));

import { defineConfig } from 'vitest/config';
import { TEST_DATABASE_URL } from './test/int/test-database-url.js';

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    globals: true,
    root: './',
    include: ['**/*.e2e-spec.ts'],
    // attendance 的 repository 會寫進 Postgres：跑之前要先 `npm run db:up`。
    // 開始前把 migration 套到測試資料庫並清空資料表
    globalSetup: ['./test/e2e-global-setup.ts'],
    // 假的 LINE 設定與測試資料庫。process.env 優先於 .env，
    // 所以不會用到本機真正的密鑰，也不會寫進開發用的資料庫
    env: {
      DATABASE_URL: TEST_DATABASE_URL,
      LINE_CHANNEL_SECRET: 'e2e-channel-secret',
      LINE_CHANNEL_ACCESS_TOKEN: 'e2e-access-token',
    },
  },
});

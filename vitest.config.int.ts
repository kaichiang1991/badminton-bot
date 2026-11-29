import { defineConfig } from 'vitest/config';
import { TEST_DATABASE_URL } from './test/int/test-database-url.js';

/**
 * 整合測試（`*.int-spec.ts`）：repository 對真的 Postgres 跑，驗 SQL、unique index、排序這些 mock 驗不到的行為。
 * 跑之前要先 `npm run db:up`。用獨立的資料庫 `badminton_bot_test`，不會動到開發用的資料。
 */
export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    globals: true,
    root: './',
    include: ['**/*.int-spec.ts'],
    // 跑測試前把 migration 套到測試資料庫
    globalSetup: ['./test/int/global-setup.ts'],
    // 所有檔案共用同一個資料庫、每個測試前清空，所以不能平行跑
    fileParallelism: false,
    // 測試程式（worker）看到的環境變數。global setup 是另一個 process，吃不到這裡，它自己帶
    env: {
      DATABASE_URL: TEST_DATABASE_URL,
      DATABASE_URL_DIRECT: TEST_DATABASE_URL,
    },
  },
});

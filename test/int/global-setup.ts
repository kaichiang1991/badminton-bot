import { execFileSync } from 'node:child_process';
import { TEST_DATABASE_URL } from './test-database-url.js';

/**
 * 把 prisma/migrations 套到測試資料庫（資料庫不存在會先建立）。整合測試開始前跑一次；e2e 也用它（test/e2e-global-setup.ts）。
 * vitest.config.int.ts 的 `test.env` 只給測試程式，這裡拿不到，所以連線字串要自己帶給 Prisma CLI
 * （prisma.config.ts 讀 DATABASE_URL_DIRECT，沒有才讀 DATABASE_URL；兩個都設，蓋過 .env）。
 */
export function migrateTestDatabase(): void {
  try {
    execFileSync('npx', ['prisma', 'migrate', 'deploy'], {
      env: {
        ...process.env,
        DATABASE_URL: TEST_DATABASE_URL,
        DATABASE_URL_DIRECT: TEST_DATABASE_URL,
      },
      stdio: 'pipe',
    });
  } catch (error) {
    const output = (error as { stdout?: Buffer }).stdout?.toString() ?? '';
    throw new Error(
      `無法把 migration 套到測試資料庫，本機的 Postgres 有開嗎？（npm run db:up）\n${output}`,
      { cause: error },
    );
  }
}

export default function setup(): void {
  migrateTestDatabase();
}

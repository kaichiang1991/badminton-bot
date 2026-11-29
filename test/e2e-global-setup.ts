import { migrateTestDatabase } from './int/global-setup.js';
import { createTestPrisma, truncateAll } from './int/test-database.js';
import { TEST_DATABASE_URL } from './int/test-database-url.js';

/**
 * e2e 開始前跑一次：把 migration 套到測試資料庫，並清空所有資料表。
 *
 * 只在整輪開始前清一次，不是每個測試前：e2e 的情境本來就靠獨立的 groupId 互相隔離，
 * 而且同一個檔案裡的 app 實例會共用還在記憶體裡的資料，中途清掉 DB 兩邊會對不起來。
 */
export default async function setup(): Promise<void> {
  migrateTestDatabase();

  // global setup 是獨立的 process，吃不到 vitest 設定裡的 test.env
  process.env.DATABASE_URL = TEST_DATABASE_URL;
  const prisma = createTestPrisma();
  try {
    await truncateAll(prisma);
  } finally {
    await prisma.$disconnect();
  }
}

import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../../src/shared/infrastructure/prisma/prisma.service.js';

/** 整合測試用的 PrismaService，連到 vitest.config.int.ts 指定的測試資料庫。 */
export function createTestPrisma(): PrismaService {
  const url = process.env.DATABASE_URL ?? '';
  // 測試會清空所有資料表：資料庫名稱不是 _test 結尾就不跑，避免清到開發或正式的資料
  if (!new URL(url).pathname.endsWith('_test')) {
    throw new Error(
      'Integration tests must run against a database whose name ends with "_test"',
    );
  }
  return new PrismaService(new ConfigService({ DATABASE_URL: url }));
}

/** 清空所有資料表，每個測試前呼叫，讓測試之間互不影響。 */
export async function truncateAll(prisma: PrismaService): Promise<void> {
  await prisma.$executeRaw`TRUNCATE TABLE players, sessions, attendances, seasons, season_members CASCADE`;
}

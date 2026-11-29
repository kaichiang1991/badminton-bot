import { Injectable, type OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../../../generated/prisma/client.js';

/**
 * 整個 app 共用的 Prisma client。各 context 的 repository 實作（infrastructure 層）注入它來存取 Postgres。
 *
 * - 連線字串只看 `DATABASE_URL`：本機是 compose.yaml 的 db，Cloud Run 上是 Neon 的 pooled 連線。
 * - 不在啟動時 `$connect()`：第一次查詢才連線，Cloud Run 冷啟動不用等 DB，
 *   Neon 也不會只因為 instance 起來就被喚醒。
 */
@Injectable()
export class PrismaService extends PrismaClient implements OnModuleDestroy {
  constructor(config: ConfigService) {
    super({
      adapter: new PrismaPg({
        connectionString: config.getOrThrow<string>('DATABASE_URL'),
      }),
    });
  }

  /** 需要 `app.enableShutdownHooks()`（見 main.ts），Cloud Run 送 SIGTERM 時才會被呼叫。 */
  async onModuleDestroy(): Promise<void> {
    await this.$disconnect();
  }
}

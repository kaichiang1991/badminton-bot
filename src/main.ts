import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';

async function bootstrap() {
  const app = await NestFactory.create(AppModule, {
    // LINE webhook 驗簽需要原始 body（req.rawBody）
    rawBody: true,
  });
  // Cloud Run 關 instance 時送 SIGTERM：讓 onModuleDestroy 跑（PrismaService 在那裡斷線）
  app.enableShutdownHooks();
  // Cloud Run 會注入 PORT（預設 8080）
  await app.listen(process.env.PORT ?? 8080);
}
await bootstrap();

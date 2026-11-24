import { NestFactory } from '@nestjs/core';
import { AppModule, ObserveInstrument } from './app.module.js';

async function bootstrap() {
  const app = await NestFactory.create(AppModule, {
    instrument: ObserveInstrument,
    // LINE webhook 驗簽需要原始 body（req.rawBody）
    rawBody: true,
  });
  // Cloud Run 會注入 PORT（預設 8080）
  await app.listen(process.env.PORT ?? 8080);
}
await bootstrap();

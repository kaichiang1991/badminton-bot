import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { HealthController } from './health/health.controller.js';
import { LineModule } from './modules/line/line.module.js';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    LineModule,
  ],
  controllers: [HealthController],
})
export class AppModule {}

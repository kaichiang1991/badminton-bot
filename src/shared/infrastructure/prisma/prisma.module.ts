import { Module } from '@nestjs/common';
import { PrismaService } from './prisma.service.js';

/**
 * 需要存取 DB 的 context module 自己 import 這個 module（不做成 @Global，依賴看得見）。
 * Nest 的 module 是 singleton，多個 context import 也只有一個 PrismaService、一個連線池。
 */
@Module({
  providers: [PrismaService],
  exports: [PrismaService],
})
export class PrismaModule {}

import { Module } from '@nestjs/common';
import { FindMemberUseCase } from './application/find-member.use-case.js';

/**
 * 在這裡把 domain/ports 的 repository 綁到 infrastructure 的實作。
 * 對外只 export application 的 use case，domain 不對外。
 *
 * TODO: InMemoryPlayerRepository 完成後補上
 *   { provide: PlayerRepository, useValue: new InMemoryPlayerRepository() }
 * 在那之前 PlayerRepository 沒有綁定，這個 module 還不能被其他 module import。
 */
@Module({
  providers: [FindMemberUseCase],
  exports: [FindMemberUseCase],
})
export class AttendanceModule {}

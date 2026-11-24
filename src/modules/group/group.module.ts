import { Module } from '@nestjs/common';
import { LeaveGroupUseCase } from './application/leave-group.use-case.js';
import { RegisterGroupUseCase } from './application/register-group.use-case.js';
import { GROUP_REPOSITORY } from './domain/group.repository.js';
import { InMemoryGroupRepository } from './infrastructure/in-memory-group.repository.js';

@Module({
  providers: [
    RegisterGroupUseCase,
    LeaveGroupUseCase,
    // 換資料庫時只改這一行：useClass: PostgresGroupRepository
    { provide: GROUP_REPOSITORY, useClass: InMemoryGroupRepository },
  ],
  exports: [RegisterGroupUseCase, LeaveGroupUseCase],
})
export class GroupModule {}

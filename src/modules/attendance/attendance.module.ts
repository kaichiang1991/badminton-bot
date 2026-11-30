import { Module } from '@nestjs/common';
import { FindPlayerByLineUserUseCase } from './application/find-player-by-line-user/find-player-by-line-user.use-case.js';
import { PlayerIdGenerator } from './application/ports/player-id-generator.js';
import { RegisterAttendanceUseCase } from './application/register-attendance/register-attendance.use-case.js';
import { PlayerRepository } from './domain/ports/player.repository.js';
import { SessionRepository } from './domain/ports/session.repository.js';
import { UuidPlayerIdGenerator } from './infrastructure/uuid-player-id-generator.js';
import { CancelAttendanceUseCase } from './application/cancel-attendance/cancel-attendance.use-case.js';
import { SeasonIdGenerator } from './application/ports/season-id-generator.js';
import { SeasonRepository } from './domain/ports/season.repository.js';
import { UuidSeasonIdGenerator } from './infrastructure/uuid-season-id-generator.js';
import { CurrentSessionResolver } from './application/current-session-resolver.js';
import { OpenSeasonUseCase } from './application/open-season/open-season.use-case.js';
import { AddSeasonMembersUseCase } from './application/add-season-members/add-season-members.use-case.js';
import { PauseSessionUseCase } from './application/pause-session/pause-session.use-case.js';
import { ResumeSessionUseCase } from './application/resume-session/resume-session.use-case.js';
import { RosterAssembler } from './application/roster-assembler.js';
import { PrismaModule } from '../../shared/infrastructure/prisma/prisma.module.js';
import { PrismaPlayerRepository } from './infrastructure/prisma-player.repository.js';
import { PrismaSessionRepository } from './infrastructure/prisma-session.repository.js';
import { PrismaSeasonRepository } from './infrastructure/prisma-season.repository.js';
import { GetSeasonDetailUseCase } from './application/get-season-detail/get-season-detail.use-case.js';

/**
 * 在這裡把 domain/ports 的 repository 綁到 infrastructure 的實作。
 * 對外只 export application 的 use case，domain 不對外。
 *
 * repository 綁的是 Postgres（Prisma）的實作，用 useClass 讓 Nest 注入 PrismaService，
 * 所以要 import PrismaModule，app 啟動也需要 DATABASE_URL。
 * in-memory 的實作還留在 infrastructure/，只給 use case 的單元測試用。
 */
@Module({
  imports: [PrismaModule],
  providers: [
    FindPlayerByLineUserUseCase,
    CurrentSessionResolver,
    RosterAssembler,
    RegisterAttendanceUseCase,
    CancelAttendanceUseCase,
    OpenSeasonUseCase,
    AddSeasonMembersUseCase,
    PauseSessionUseCase,
    ResumeSessionUseCase,
    GetSeasonDetailUseCase,
    { provide: PlayerRepository, useClass: PrismaPlayerRepository },
    { provide: SessionRepository, useClass: PrismaSessionRepository },
    { provide: SeasonRepository, useClass: PrismaSeasonRepository },
    { provide: PlayerIdGenerator, useClass: UuidPlayerIdGenerator },
    { provide: SeasonIdGenerator, useClass: UuidSeasonIdGenerator },
  ],
  exports: [
    FindPlayerByLineUserUseCase,
    RegisterAttendanceUseCase,
    CancelAttendanceUseCase,
    OpenSeasonUseCase,
    AddSeasonMembersUseCase,
    PauseSessionUseCase,
    ResumeSessionUseCase,
    GetSeasonDetailUseCase,
  ],
})
export class AttendanceModule {}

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
import { InMemorySeasonRepository } from './infrastructure/in-memory-season.repository.js';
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

/**
 * 在這裡把 domain/ports 的 repository 綁到 infrastructure 的實作。
 * 對外只 export application 的 use case，domain 不對外。
 *
 * repository 先綁 in-memory，用 useValue 建一個實例讓整個 app 共用同一份資料；
 * 換成 Postgres 時只改這幾行。
 * Cloud Run 縮到 0 或重新部署時，in-memory 的資料會消失。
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
    { provide: PlayerRepository, useClass: PrismaPlayerRepository },
    { provide: SessionRepository, useClass: PrismaSessionRepository },
    { provide: SeasonRepository, useValue: InMemorySeasonRepository.empty() },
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
  ],
})
export class AttendanceModule {}

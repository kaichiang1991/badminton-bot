import { ConfigModule } from '@nestjs/config';
import { Test, type TestingModule } from '@nestjs/testing';
import {
  createTestPrisma,
  truncateAll,
} from '../../../test/int/test-database.js';
import { AttendanceModule } from './attendance.module.js';
import { FindPlayerByLineUserUseCase } from './application/find-player-by-line-user/find-player-by-line-user.use-case.js';
import { FindPlayerByLineUserInput } from './application/find-player-by-line-user/find-player-by-line-user.input.js';
import { RegisterAttendanceUseCase } from './application/register-attendance/register-attendance.use-case.js';
import { RegisterAttendanceInput } from './application/register-attendance/register-attendance.input.js';
import { CancelAttendanceUseCase } from './application/cancel-attendance/cancel-attendance.use-case.js';
import { CancelAttendanceInput } from './application/cancel-attendance/cancel-attendance.input.js';
import { CurrentSessionResolver } from './application/current-session-resolver.js';
import { OpenSeasonUseCase } from './application/open-season/open-season.use-case.js';
import { OpenSeasonInput } from './application/open-season/open-season.input.js';
import { PauseSessionUseCase } from './application/pause-session/pause-session.use-case.js';
import { PauseSessionInput } from './application/pause-session/pause-session.input.js';
import { ResumeSessionUseCase } from './application/resume-session/resume-session.use-case.js';
import { ResumeSessionInput } from './application/resume-session/resume-session.input.js';
import { PlayerRepository } from './domain/ports/player.repository.js';
import { SeasonRepository } from './domain/ports/season.repository.js';
import { SessionRepository } from './domain/ports/session.repository.js';
import { SessionId } from './domain/session-id.js';
import { WeekOf } from './domain/week-of.js';
import { SeasonIdGenerator } from './application/ports/season-id-generator.js';
import { InMemorySeasonRepository } from './infrastructure/in-memory-season.repository.js';
import { PrismaPlayerRepository } from './infrastructure/prisma-player.repository.js';
import { PrismaSessionRepository } from './infrastructure/prisma-session.repository.js';
import { UuidSeasonIdGenerator } from './infrastructure/uuid-season-id-generator.js';

/**
 * 確認 DI 綁定完整：少了 @Injectable 或 port 沒綁定時，compile() 會失敗。
 *
 * 是整合測試（連測試資料庫）：module 綁的是 Prisma 的 repository，use case 會真的讀寫 Postgres。
 * AttendanceModule 靠 AppModule 的全域 ConfigModule 取得 DATABASE_URL，單獨載入時要自己補上。
 */
describe('AttendanceModule', () => {
  const prisma = createTestPrisma();
  let moduleRef: TestingModule;

  beforeEach(async () => {
    await truncateAll(prisma);
    moduleRef = await Test.createTestingModule({
      imports: [
        // 只讀 process.env（vitest.config.int.ts 給的測試資料庫），不讀 .env
        ConfigModule.forRoot({ isGlobal: true, ignoreEnvFile: true }),
        AttendanceModule,
      ],
    }).compile();
  });

  afterEach(async () => {
    // 觸發 PrismaService.onModuleDestroy，關掉這個 module 的連線
    await moduleRef.close();
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('binds the player and session repositories to the Prisma implementations', () => {
    expect(moduleRef.get(PlayerRepository)).toBeInstanceOf(
      PrismaPlayerRepository,
    );
    expect(moduleRef.get(SessionRepository)).toBeInstanceOf(
      PrismaSessionRepository,
    );
  });

  it('binds the season ports to their implementations', () => {
    // 還沒有 use case 用到它們（Step 7 / 3-3 才用），先確認綁定存在
    expect(moduleRef.get(SeasonRepository)).toBeInstanceOf(
      InMemorySeasonRepository,
    );
    expect(moduleRef.get(SeasonIdGenerator)).toBeInstanceOf(
      UuidSeasonIdGenerator,
    );
  });

  it('resolves CurrentSessionResolver sharing the same session repository', async () => {
    const current = await moduleRef
      .get(CurrentSessionResolver)
      .resolve('G1', new Date('2026-11-25T04:00:00Z'));

    expect(current).toMatchObject({ kind: 'open', isNew: true });
    // resolver 開場後存進的是 module 綁定的那一份 repository
    expect(
      await moduleRef
        .get(SessionRepository)
        .findById(SessionId.of('G1', WeekOf.parse('2026-W48'))),
    ).not.toBeNull();
  });

  it('resolves FindPlayerByLineUserUseCase with the bound player repository', async () => {
    const useCase = moduleRef.get(FindPlayerByLineUserUseCase);

    expect(
      await useCase.execute(
        FindPlayerByLineUserInput.of({ groupId: 'G1', lineUserId: 'L1' }),
      ),
    ).toBeNull();
  });

  it('resolves RegisterAttendanceUseCase sharing the same player repository', async () => {
    const result = await moduleRef.get(RegisterAttendanceUseCase).execute(
      RegisterAttendanceInput.self({
        groupId: 'G1',
        lineUserId: 'L1',
        displayName: 'MemberName',
        now: new Date('2026-11-25T04:00:00Z'),
      }),
    );

    expect(result).toEqual({
      status: 'registered',
      playerName: 'MemberName',
      position: 1,
      playDate: '2026-11-25',
      roster: [{ name: 'MemberName', walkIn: false }],
      absentees: [],
    });
    expect(
      await moduleRef
        .get(FindPlayerByLineUserUseCase)
        .execute(
          FindPlayerByLineUserInput.of({ groupId: 'G1', lineUserId: 'L1' }),
        ),
    ).toMatchObject({ displayName: 'MemberName' });
  });

  it('resolves CancelAttendanceUseCase sharing the same session repository', async () => {
    const now = new Date('2026-11-25T04:00:00Z');

    await moduleRef.get(RegisterAttendanceUseCase).execute(
      RegisterAttendanceInput.self({
        groupId: 'G1',
        lineUserId: 'L1',
        displayName: 'MemberName',
        now,
      }),
    );
    const result = await moduleRef
      .get(CancelAttendanceUseCase)
      .execute(
        CancelAttendanceInput.self({ groupId: 'G1', lineUserId: 'L1', now }),
      );

    // register 和 cancel 拿到不同的 repository 實例時，這裡會是 not-registered
    expect(result).toEqual({
      status: 'canceled',
      playerName: 'MemberName',
      playDate: '2026-11-25',
      roster: [],
      absentees: [],
    });
  });

  it('resolves PauseSessionUseCase sharing the same season repository', async () => {
    // season repository 是 useValue，跨測試共用，所以用獨立的 groupId
    const groupId = 'G-PAUSE';
    const now = new Date('2026-11-25T04:00:00Z');

    await moduleRef
      .get(OpenSeasonUseCase)
      .execute(
        OpenSeasonInput.of({ groupId, startDate: '2026-11-25', count: 3, now }),
      );
    const result = await moduleRef
      .get(PauseSessionUseCase)
      .execute(PauseSessionInput.current({ groupId, now }));

    // pause 和 open-season 拿到不同的 repository 實例時，這裡會是 no-season
    expect(result).toEqual({
      status: 'paused',
      playDate: '2026-11-25',
      lastDate: '2026-12-16',
    });
    // 暫停後，那週的 +1 經 CurrentSessionResolver 回 paused
    await expect(
      moduleRef
        .get(RegisterAttendanceUseCase)
        .execute(RegisterAttendanceInput.proxy({ groupId, name: '小明', now })),
    ).resolves.toMatchObject({ status: 'paused', playDate: '2026-11-25' });
  });

  it('resolves ResumeSessionUseCase sharing the same season repository', async () => {
    // season repository 是 useValue，跨測試共用，所以用獨立的 groupId
    const groupId = 'G-RESUME';
    const now = new Date('2026-11-25T04:00:00Z');

    await moduleRef
      .get(OpenSeasonUseCase)
      .execute(
        OpenSeasonInput.of({ groupId, startDate: '2026-11-25', count: 3, now }),
      );
    await moduleRef
      .get(PauseSessionUseCase)
      .execute(PauseSessionInput.current({ groupId, now }));
    const result = await moduleRef
      .get(ResumeSessionUseCase)
      .execute(ResumeSessionInput.current({ groupId, now }));

    // resume 和 pause 拿到不同的 repository 實例時，這裡會是 no-season
    expect(result).toEqual({
      status: 'resumed',
      playDate: '2026-11-25',
      lastDate: '2026-12-09',
    });
    // 恢復後，那週的 +1 照常報名
    await expect(
      moduleRef
        .get(RegisterAttendanceUseCase)
        .execute(RegisterAttendanceInput.proxy({ groupId, name: '小明', now })),
    ).resolves.toMatchObject({ status: 'registered', playDate: '2026-11-25' });
  });
});

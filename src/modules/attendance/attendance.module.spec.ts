import { Test } from '@nestjs/testing';
import { AttendanceModule } from './attendance.module.js';
import { FindPlayerByLineUserUseCase } from './application/find-player-by-line-user/find-player-by-line-user.use-case.js';
import { FindPlayerByLineUserInput } from './application/find-player-by-line-user/find-player-by-line-user.input.js';
import { RegisterAttendanceUseCase } from './application/register-attendance/register-attendance.use-case.js';
import { RegisterAttendanceInput } from './application/register-attendance/register-attendance.input.js';
import { CancelAttendanceUseCase } from './application/cancel-attendance/cancel-attendance.use-case.js';
import { CancelAttendanceInput } from './application/cancel-attendance/cancel-attendance.input.js';
import { CurrentSessionResolver } from './application/current-session-resolver.js';
import { SeasonRepository } from './domain/ports/season.repository.js';
import { SessionRepository } from './domain/ports/session.repository.js';
import { SessionId } from './domain/session-id.js';
import { WeekOf } from './domain/week-of.js';
import { SeasonIdGenerator } from './application/ports/season-id-generator.js';
import { InMemorySeasonRepository } from './infrastructure/in-memory-season.repository.js';
import { UuidSeasonIdGenerator } from './infrastructure/uuid-season-id-generator.js';

/** 確認 DI 綁定完整：少了 @Injectable 或 port 沒綁定時，compile() 會失敗 */
describe('AttendanceModule', () => {
  it('binds the season ports to their implementations', async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AttendanceModule],
    }).compile();

    // 還沒有 use case 用到它們（Step 7 / 3-3 才用），先確認綁定存在
    expect(moduleRef.get(SeasonRepository)).toBeInstanceOf(InMemorySeasonRepository);
    expect(moduleRef.get(SeasonIdGenerator)).toBeInstanceOf(UuidSeasonIdGenerator);
  });

  it('resolves CurrentSessionResolver sharing the same session repository', async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AttendanceModule],
    }).compile();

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

  it('resolves FindPlayerByLineUserUseCase with the in-memory repository', async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AttendanceModule],
    }).compile();

    const useCase = moduleRef.get(FindPlayerByLineUserUseCase);

    expect(
      await useCase.execute(FindPlayerByLineUserInput.of({ groupId: 'G1', lineUserId: 'L1' })),
    ).toBeNull();
  });

  it('resolves RegisterAttendanceUseCase sharing the same player repository', async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AttendanceModule],
    }).compile();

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
      roster: ['MemberName'],
    });
    expect(
      await moduleRef
        .get(FindPlayerByLineUserUseCase)
        .execute(FindPlayerByLineUserInput.of({ groupId: 'G1', lineUserId: 'L1' })),
    ).toMatchObject({ displayName: 'MemberName' });
  });

  it('resolves CancelAttendanceUseCase sharing the same session repository', async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AttendanceModule],
    }).compile();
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
      .execute(CancelAttendanceInput.self({ groupId: 'G1', lineUserId: 'L1', now }));

    // register 和 cancel 拿到不同的 repository 實例時，這裡會是 not-registered
    expect(result).toEqual({
      status: 'canceled',
      playerName: 'MemberName',
      playDate: '2026-11-25',
      roster: [],
    });
  });
});

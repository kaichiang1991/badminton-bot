import { Test } from '@nestjs/testing';
import { AttendanceModule } from './attendance.module.js';
import { FindMemberUseCase } from './application/find-member.use-case.js';
import { FindMemberInput } from './application/find-member.input.js';
import { RegisterAttendanceUseCase } from './application/register-attendance.use-case.js';
import { RegisterAttendanceInput } from './application/register-attendance.input.js';

/** 確認 DI 綁定完整：少了 @Injectable 或 port 沒綁定時，compile() 會失敗 */
describe('AttendanceModule', () => {
  it('resolves FindMemberUseCase with the in-memory repository', async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AttendanceModule],
    }).compile();

    const useCase = moduleRef.get(FindMemberUseCase);

    expect(
      await useCase.execute(FindMemberInput.of({ groupId: 'G1', lineUserId: 'L1' })),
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
        .get(FindMemberUseCase)
        .execute(FindMemberInput.of({ groupId: 'G1', lineUserId: 'L1' })),
    ).toMatchObject({ displayName: 'MemberName' });
  });
});

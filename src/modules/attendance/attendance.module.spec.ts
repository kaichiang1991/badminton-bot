import { Test } from '@nestjs/testing';
import { AttendanceModule } from './attendance.module.js';
import { FindMemberUseCase } from './application/find-member.use-case.js';
import { FindMemberInput } from './application/find-member.input.js';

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
});

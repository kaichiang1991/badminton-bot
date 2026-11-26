import { FindMemberInput } from './find-member.input.js';
import { UseCase } from '../../../shared/application/index.js';

interface MemberDto {
  lineUserId: string;
  displayName: string;
}

class FindMemberUseCase implements UseCase<FindMemberInput, MemberDto> {
  execute(input: FindMemberInput): MemberDto {
    return { lineUserId: input.lineUserId, displayName: 'Test' };
  }
}

const input = () => FindMemberInput.of({ groupId: 'G1', lineUserId: 'L1' });

describe('FindMemberUseCase', () => {
  it('return null when member is not found', () => {
    const useCase = new FindMemberUseCase();
  });
});

import { FindMemberInput } from './find-member.input.js';
import { UseCase } from '../../../shared/application/index.js';
import { PlayerRepository } from '../domain/ports/player-repository.js';

interface MemberDto {
  lineUserId: string;
  displayName: string;
}

class FindMemberUseCase implements UseCase<FindMemberInput, MemberDto> {
  constructor(private readonly playerRepository: PlayerRepository) {}

  execute(input: FindMemberInput): MemberDto {
    const player = this.playerRepository.findByGroupAndLineUserId(
      input.groupId,
      input.lineUserId,
    );
    return null;
    // return { lineUserId: input.lineUserId, displayName: 'Test' };
  }
}

type PlayerResult = 'found' | 'not-found';
class FakePlayerRepository extends PlayerRepository {
  constructor(private result: PlayerResult) {
    super();
  }
  static of(result: PlayerResult) {
    return new FakePlayerRepository(result);
  }

  findByGroupAndLineUserId(
    groupId: string,
    lineUserId: string,
  ): Promise<string | null> {
    return Promise.resolve(this.result === 'found' ? 'P1' : null);
  }
}

const input = () => FindMemberInput.of({ groupId: 'G1', lineUserId: 'L1' });

describe('FindMemberUseCase', () => {
  it('return null when member is not found', () => {
    const useCase = new FindMemberUseCase(FakePlayerRepository.of('not-found'));
    expect(useCase.execute(input())).toBeNull();
  });
});

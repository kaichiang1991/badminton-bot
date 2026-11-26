import { FindMemberInput } from './find-member.input.js';
import { PlayerRepository } from '../domain/ports/player-repository.js';
import { Player } from '../domain/player.js';
import { PlayerId } from '../domain/player-id.js';
import { FindMemberUseCase } from './find-member.use-case.js';

type PlayerResult = 'found' | 'not-found';
class FakePlayerRepository extends PlayerRepository {
  constructor(private result: PlayerResult) {
    super();
  }
  static of(result: PlayerResult) {
    return new FakePlayerRepository(result);
  }

  findByGroupAndLineUserId(): Promise<Player | null> {
    return Promise.resolve(
      this.result === 'found'
        ? Player.restore({
            id: PlayerId.of('P1'),
            groupId: 'G1',
            displayName: 'Test',
            lineUserId: 'L1',
          })
        : null,
    );
  }
}

const input = () => FindMemberInput.of({ groupId: 'G1', lineUserId: 'L1' });

describe('FindMemberUseCase', () => {
  it('return null when member is not found', async () => {
    const useCase = new FindMemberUseCase(FakePlayerRepository.of('not-found'));
    expect(await useCase.execute(input())).toBeNull();
  });

  it('return member dto when member is found', async () => {
    const useCase = new FindMemberUseCase(FakePlayerRepository.of('found'));

    expect(await useCase.execute(input())).toEqual({
      lineUserId: 'L1',
      displayName: 'Test',
    });
  });
});

import { FindMemberInput } from './find-member.input.js';
import { PlayerRepository } from '../domain/ports/player.repository.js';
import { Player } from '../domain/player.js';
import { PlayerId } from '../domain/player-id.js';
import { FindMemberUseCase } from './find-member.use-case.js';
import { InMemoryPlayerRepository } from '../infrastructure/in-memory-player.repository.js';

const member = Player.restore({
  id: PlayerId.of('P1'),
  groupId: 'G1',
  displayName: 'Test',
  lineUserId: 'L1',
});

const input = (p: { groupId?: string; lineUserId?: string } = {}) =>
  FindMemberInput.of({ groupId: 'G1', lineUserId: 'L1', ...p });

describe('FindMemberUseCase', () => {
  it('returns member dto when member is found', async () => {
    const useCase = new FindMemberUseCase(
      InMemoryPlayerRepository.with(member),
    );

    expect(await useCase.execute(input())).toEqual({
      playerId: 'P1',
      displayName: 'Test',
    });
  });

  it('returns null when no player has the lineUserId', async () => {
    const useCase = new FindMemberUseCase(
      InMemoryPlayerRepository.with(member),
    );

    expect(await useCase.execute(input({ lineUserId: 'L2' }))).toBeNull();
  });

  it('returns null when the lineUserId belongs to a player in another group', async () => {
    const useCase = new FindMemberUseCase(
      InMemoryPlayerRepository.with(member),
    );

    expect(await useCase.execute(input({ groupId: 'G2' }))).toBeNull();
  });
});

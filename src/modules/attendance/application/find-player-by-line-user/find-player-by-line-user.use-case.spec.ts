import { FindPlayerByLineUserInput } from './find-player-by-line-user.input.js';
import { Player } from '../../domain/player.js';
import { PlayerId } from '../../domain/player-id.js';
import { FindPlayerByLineUserUseCase } from './find-player-by-line-user.use-case.js';
import { InMemoryPlayerRepository } from '../../infrastructure/in-memory-player.repository.js';

const linkedPlayer = Player.restore({
  id: PlayerId.of('P1'),
  groupId: 'G1',
  displayName: 'Test',
  lineUserId: 'L1',
});

const input = (p: { groupId?: string; lineUserId?: string } = {}) =>
  FindPlayerByLineUserInput.of({ groupId: 'G1', lineUserId: 'L1', ...p });

describe('FindPlayerByLineUserUseCase', () => {
  it('returns player dto when the player is found', async () => {
    const useCase = new FindPlayerByLineUserUseCase(
      InMemoryPlayerRepository.with(linkedPlayer),
    );

    expect(await useCase.execute(input())).toEqual({
      playerId: 'P1',
      displayName: 'Test',
    });
  });

  it('returns null when no player has the lineUserId', async () => {
    const useCase = new FindPlayerByLineUserUseCase(
      InMemoryPlayerRepository.with(linkedPlayer),
    );

    expect(await useCase.execute(input({ lineUserId: 'L2' }))).toBeNull();
  });

  it('returns null when the lineUserId belongs to a player in another group', async () => {
    const useCase = new FindPlayerByLineUserUseCase(
      InMemoryPlayerRepository.with(linkedPlayer),
    );

    expect(await useCase.execute(input({ groupId: 'G2' }))).toBeNull();
  });
});

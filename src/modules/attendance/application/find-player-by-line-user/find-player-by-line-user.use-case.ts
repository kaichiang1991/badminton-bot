import { Injectable } from '@nestjs/common';
import { UseCase } from '../../../../shared/application/index.js';
import { FindPlayerByLineUserInput } from './find-player-by-line-user.input.js';
import { PlayerDto } from '../player.dto.js';
import { PlayerRepository } from '../../domain/ports/player.repository.js';
import { Player } from '../../domain/player.js';

const toDto = (player: Player): PlayerDto => ({
  playerId: player.id.value,
  displayName: player.displayName,
});

@Injectable()
export class FindPlayerByLineUserUseCase implements UseCase<
  FindPlayerByLineUserInput,
  Promise<PlayerDto | null>
> {
  constructor(private readonly playerRepository: PlayerRepository) {}

  async execute(input: FindPlayerByLineUserInput): Promise<PlayerDto | null> {
    const player = await this.playerRepository.findByGroupAndLineUserId(
      input.groupId,
      input.lineUserId,
    );

    if (!player) return null;

    return toDto(player);
  }
}

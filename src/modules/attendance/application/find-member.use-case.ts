import { Injectable } from '@nestjs/common';
import { UseCase } from '../../../shared/application/index.js';
import { FindMemberInput } from './find-member.input.js';
import { MemberDto } from './member.dto.js';
import { PlayerRepository } from '../domain/ports/player.repository.js';
import { Player } from '../domain/player.js';

const toDto = (player: Player): MemberDto => ({
  playerId: player.id.value,
  displayName: player.displayName,
});

@Injectable()
export class FindMemberUseCase implements UseCase<
  FindMemberInput,
  Promise<MemberDto | null>
> {
  constructor(private readonly playerRepository: PlayerRepository) {}

  async execute(input: FindMemberInput): Promise<MemberDto | null> {
    const player = await this.playerRepository.findByGroupAndLineUserId(
      input.groupId,
      input.lineUserId,
    );

    if (!player) return null;

    return toDto(player);
  }
}

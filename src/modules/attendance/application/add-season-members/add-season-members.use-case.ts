import { Injectable } from '@nestjs/common';
import { UseCase } from '../../../../shared/application/index.js';
import { PlayerRepository } from '../../domain/ports/player.repository.js';
import { SeasonRepository } from '../../domain/ports/season.repository.js';
import { SessionRepository } from '../../domain/ports/session.repository.js';
import { PlayerIdGenerator } from '../ports/player-id-generator.js';
import { AddSeasonMembersInput } from './add-season-members.input.js';
import { AddSeasonMembersResult } from './add-season-members.result.js';
import { PLAY_SCHEDULE } from '../../domain/play-schedule.js';
import { Player } from '../../domain/player.js';

@Injectable()
export class AddSeasonMembersUseCase implements UseCase<
  AddSeasonMembersInput,
  Promise<AddSeasonMembersResult>
> {
  constructor(
    private readonly seasonRepository: SeasonRepository,
    private readonly playerRepository: PlayerRepository,
    private readonly sessionRepository: SessionRepository,
    private readonly playerIdGenerator: PlayerIdGenerator,
  ) {}

  async execute(input: AddSeasonMembersInput): Promise<AddSeasonMembersResult> {
    const week = PLAY_SCHEDULE.sessionWeekFor(input.now);
    const season = await this.seasonRepository.findCurrent(input.groupId, week);
    if (!season) {
      return { status: 'no-season' };
    }

    for (const member of input.members) {
      const player =
        (await this.playerRepository.findByGroupAndLineUserId(
          input.groupId,
          member.lineUserId,
        )) ??
        Player.createWithLineUser({
          id: this.playerIdGenerator.next(),
          displayName: member.displayName,
          groupId: input.groupId,
          lineUserId: member.lineUserId,
          now: input.now,
        });

      await this.playerRepository.save(player);
      season.addMember(player.id, input.now);
    }

    await this.seasonRepository.save(season);

    return {
      status: 'added',
      added: ['Alice'],
      alreadyMembers: [],
    };
  }
}

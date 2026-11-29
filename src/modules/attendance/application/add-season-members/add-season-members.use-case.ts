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
import { AlreadySeasonMemberError } from '../../domain/season-errors.js';
import { SessionId } from '../../domain/session-id.js';
import { PlayerId } from '../../domain/player-id.js';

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

    const added: { id: PlayerId; displayName: string }[] = [],
      alreadyMembers: string[] = [];

    const session = await this.sessionRepository.findById(
      SessionId.of(input.groupId, week),
    );

    await Promise.all(
      input.members.map(async (member) => {
        let player = await this.playerRepository.findByGroupAndLineUserId(
          input.groupId,
          member.lineUserId,
        );

        if (!player) {
          player = Player.createWithLineUser({
            id: this.playerIdGenerator.next(),
            displayName: member.displayName,
            groupId: input.groupId,
            lineUserId: member.lineUserId,
            now: input.now,
          });
          await this.playerRepository.save(player);
        }

        try {
          season.addMember(player.id, input.now);
          added.push({ id: player.id, displayName: player.displayName });
        } catch (e) {
          if (e instanceof AlreadySeasonMemberError) {
            alreadyMembers.push(player.displayName);
          } else {
            throw e;
          }
        }
      }),
    );

    await this.seasonRepository.save(season);

    if (session && !season.isPaused(week) && season.isPlayWeek(week)) {
      added.map(({ id }) => {
        // 同時加入當週已開的場次
        if (!session.roster.some((a) => a.id.equals(id))) {
          session.register(id, input.now);
        }
      });
      await this.sessionRepository.save(session);
    }

    return {
      status: 'added',
      added: added.map(({ displayName }) => displayName),
      alreadyMembers,
    };
  }
}

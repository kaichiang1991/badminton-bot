import { Injectable } from '@nestjs/common';
import { UseCase } from '../../../../shared/application/index.js';
import { PLAY_SCHEDULE } from '../../domain/play-schedule.js';
import { Player } from '../../domain/player.js';
import { PlayerRepository } from '../../domain/ports/player.repository.js';
import { SessionRepository } from '../../domain/ports/session.repository.js';
import { AlreadyRegisteredError } from '../../domain/session-errors.js';
import { Session } from '../../domain/session.js';
import { PlayerId } from '../../domain/player-id.js';
import { PlayerIdGenerator } from '../ports/player-id-generator.js';
import { RegisterAttendanceInput } from './register-attendance.input.js';
import { RegisterAttendanceResult } from './register-attendance.result.js';
import { CurrentSessionResolver } from '../current-session-resolver.js';
import { RosterAssembler, rosterOrder } from '../roster-assembler.js';
import { RosterDto } from '../roster.dto.js';

const toDto = (
  session: Session,
  player: Player,
  status: 'registered' | 'already-registered',
  playDate: string,
  seasonMemberIds: PlayerId[] | null,
  roster: RosterDto,
): RegisterAttendanceResult => ({
  status,
  playerName: player.displayName,
  // 順位和回覆的名單一致（季租在前），不是單純的報名順序
  position:
    rosterOrder(session, seasonMemberIds).findIndex((id) =>
      id.equals(player.id),
    ) + 1,
  playDate,
  ...roster,
});

@Injectable()
export class RegisterAttendanceUseCase implements UseCase<
  RegisterAttendanceInput,
  Promise<RegisterAttendanceResult>
> {
  constructor(
    private readonly sessionRepository: SessionRepository,
    private readonly playerRepository: PlayerRepository,
    private readonly playerIdGenerator: PlayerIdGenerator,
    private readonly currentSessionResolver: CurrentSessionResolver,
    private readonly rosterAssembler: RosterAssembler,
  ) {}

  async execute(
    input: RegisterAttendanceInput,
  ): Promise<RegisterAttendanceResult> {
    const currentSession = await this.currentSessionResolver.resolve(
      input.groupId,
      input.now,
    );

    const playDate = PLAY_SCHEDULE.playDateOf(currentSession.week);

    if (currentSession.kind === 'paused') {
      return {
        status: 'paused',
        playDate,
        roster: [],
      };
    }

    const { target } = input;
    let existing: Player | null;
    let player: Player;
    if (target.kind === 'self') {
      existing = await this.playerRepository.findByGroupAndLineUserId(
        input.groupId,
        target.lineUserId,
      );
      player =
        existing ??
        Player.createWithLineUser({
          id: this.playerIdGenerator.next(),
          groupId: input.groupId,
          displayName: target.displayName,
          lineUserId: target.lineUserId,
          now: input.now,
        });
    } else {
      existing = await this.playerRepository.findUnlinkedByName(
        input.groupId,
        target.name,
      );
      player =
        existing ??
        Player.createByName({
          id: this.playerIdGenerator.next(),
          groupId: input.groupId,
          displayName: target.name,
          now: input.now,
        });
    }

    if (!existing) {
      await this.playerRepository.save(player);
    }

    const { session, isNew, seasonMemberIds } = currentSession;

    try {
      session.register(player.id, input.now);
    } catch (e) {
      if (e instanceof AlreadyRegisteredError)
        return toDto(
          session,
          player,
          isNew ? 'registered' : 'already-registered',
          playDate,
          seasonMemberIds,
          await this.rosterAssembler.assemble(session, seasonMemberIds),
        );
      throw e;
    }

    await this.sessionRepository.save(session);

    return toDto(
      session,
      player,
      'registered',
      playDate,
      seasonMemberIds,
      await this.rosterAssembler.assemble(session, seasonMemberIds),
    );
  }
}

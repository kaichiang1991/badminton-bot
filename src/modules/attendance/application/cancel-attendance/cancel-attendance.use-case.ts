import { UseCase } from '../../../../shared/application/index.js';
import { CancelAttendanceInput } from './cancel-attendance.input.js';
import { CancelAttendanceResult } from './cancel-attendance.result.js';
import { SessionRepository } from '../../domain/ports/session.repository.js';
import { PlayerRepository } from '../../domain/ports/player.repository.js';
import { Player } from '../../domain/player.js';
import { PLAY_SCHEDULE } from '../../domain/play-schedule.js';
import { NotRegisteredError } from '../../domain/session-errors.js';
import { Injectable } from '@nestjs/common';
import { CurrentSessionResolver } from '../current-session-resolver.js';
import { RosterAssembler } from '../roster-assembler.js';
import { RosterDto } from '../roster.dto.js';

@Injectable()
export class CancelAttendanceUseCase implements UseCase<
  CancelAttendanceInput,
  Promise<CancelAttendanceResult>
> {
  constructor(
    private readonly sessionRepository: SessionRepository,
    private readonly playerRepository: PlayerRepository,
    private readonly currentSessionResolver: CurrentSessionResolver,
    private readonly rosterAssembler: RosterAssembler,
  ) {}

  async execute(input: CancelAttendanceInput): Promise<CancelAttendanceResult> {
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
    const player: Player | null =
      target.kind === 'self'
        ? await this.playerRepository.findByGroupAndLineUserId(
            input.groupId,
            target.lineUserId,
          )
        : await this.playerRepository.findUnlinkedByName(
            input.groupId,
            target.name,
          );

    const playerName =
      player?.displayName ?? (target.kind === 'proxy' ? target.name : null);

    const { session, seasonMemberIds } = currentSession;
    const roster = () =>
      this.rosterAssembler.assemble(session, seasonMemberIds);

    if (!player) {
      return this.notRegistered(playerName, playDate, await roster());
    }

    try {
      session.cancel(player.id, input.now);
    } catch (e) {
      if (e instanceof NotRegisteredError) {
        return this.notRegistered(playerName, playDate, await roster());
      }
      throw e;
    }
    await this.sessionRepository.save(session);

    return {
      status: 'canceled',
      playerName,
      playDate,
      ...(await roster()),
    };
  }

  private notRegistered(
    playerName: string | null,
    playDate: string,
    roster: RosterDto,
  ): CancelAttendanceResult {
    return {
      status: 'not-registered',
      playerName,
      playDate,
      ...roster,
    };
  }
}

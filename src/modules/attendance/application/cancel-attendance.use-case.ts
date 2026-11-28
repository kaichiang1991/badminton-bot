import { UseCase } from '../../../shared/application/index.js';
import { CancelAttendanceInput } from './cancel-attendance.input.js';
import { CancelAttendanceResult } from './cancel-attendance.result.js';
import { SessionRepository } from '../domain/ports/session.repository.js';
import { PlayerRepository } from '../domain/ports/player.repository.js';
import { Player } from '../domain/player.js';
import { PLAY_SCHEDULE } from '../domain/play-schedule.js';
import { Session } from '../domain/session.js';
import { NotRegisteredError } from '../domain/session-errors.js';
import { Injectable } from '@nestjs/common';
import { CurrentSessionResolver } from './current-session-resolver.js';

@Injectable()
export class CancelAttendanceUseCase implements UseCase<
  CancelAttendanceInput,
  Promise<CancelAttendanceResult>
> {
  constructor(
    private readonly sessionRepository: SessionRepository,
    private readonly playerRepository: PlayerRepository,
    private readonly currentSessionResolver: CurrentSessionResolver,
  ) {}

  async execute(input: CancelAttendanceInput): Promise<CancelAttendanceResult> {
    const currentSession = await this.currentSessionResolver.resolve(
      input.groupId,
      input.now,
    );

    if (currentSession.kind === 'paused') {
      return {
        status: 'paused',
        playDate: PLAY_SCHEDULE.playDateOf(currentSession.week),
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

    const { session } = currentSession;

    if (!session || !player) {
      return this.notRegistered(
        playerName,
        PLAY_SCHEDULE.playDateOf(currentSession.week),
        session,
      );
    }

    try {
      session.cancel(player.id, input.now);
    } catch (e) {
      if (e instanceof NotRegisteredError) {
        return this.notRegistered(
          playerName,
          PLAY_SCHEDULE.playDateOf(currentSession.week),
          session,
        );
      }
      throw e;
    }
    await this.sessionRepository.save(session);

    return {
      status: 'canceled',
      playerName,
      playDate: PLAY_SCHEDULE.playDateOf(currentSession.week),
      roster: await this.getSessionRosterNames(session),
    };
  }

  private async notRegistered(
    playerName: string | null,
    playDate: string,
    session: Session | null,
  ): Promise<CancelAttendanceResult> {
    return {
      status: 'not-registered',
      playerName,
      playDate,
      roster: session ? await this.getSessionRosterNames(session) : [],
    };
  }

  // todo: 收回session或者player
  private async getSessionRosterNames(session: Session): Promise<string[]> {
    const players = await this.playerRepository.findAllByIds(
      session.roster.map((a) => a.id),
    );
    // findAllByIds 不保證順序，名單順序以 session.roster（報名時間）為準
    return session.roster.map((attendance) => {
      const found = players.find((p) => p.id.equals(attendance.id));
      if (!found) {
        // session 有這個人卻沒有 Player，代表資料壞了，不要回一行空白
        throw new Error(`Player not found: ${attendance.id.value}`);
      }
      return found.displayName;
    });
  }
}

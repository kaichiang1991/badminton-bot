import { Injectable } from '@nestjs/common';
import { UseCase } from '../../../shared/application/index.js';
import { PLAY_SCHEDULE } from '../domain/play-schedule.js';
import { Player } from '../domain/player.js';
import { PlayerRepository } from '../domain/ports/player.repository.js';
import { SessionRepository } from '../domain/ports/session.repository.js';
import { AlreadyRegisteredError } from '../domain/session-errors.js';
import { SessionId } from '../domain/session-id.js';
import { Session } from '../domain/session.js';
import { PlayerIdGenerator } from './ports/player-id-generator.js';
import { RegisterAttendanceInput } from './register-attendance.input.js';
import { RegisterAttendanceResult } from './register-attendance.result.js';
import { CurrentSessionResolver } from './current-session-resolver.js';

const toDto = (
  session: Session,
  player: Player,
  status: RegisterAttendanceResult['status'],
  playDate: string,
  roster: string[],
): RegisterAttendanceResult => ({
  status,
  playerName: player.displayName,
  position: session.roster.findIndex((a) => a.id.value === player.id.value) + 1,
  playDate,
  roster,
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
  ) {}

  async execute(
    input: RegisterAttendanceInput,
  ): Promise<RegisterAttendanceResult> {
    const currentSession = await this.currentSessionResolver.resolve(
      input.groupId,
      input.now,
    );

    if (currentSession.kind === 'paused') {
      // todo:
      return {
        status: 'paused',
        playDate: '',
        playerName: '',
        position: 0,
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

    const { session, week, isNew } = currentSession;
    const playDate = PLAY_SCHEDULE.playDateOf(week);

    if (isNew) {
      return toDto(
        session,
        player,
        'registered',
        playDate,
        await this.getSessionRosterNames(session),
      );
    }

    try {
      session.register(player.id, input.now);
    } catch (e) {
      if (e instanceof AlreadyRegisteredError)
        return toDto(
          session,
          player,
          'already-registered',
          playDate,
          await this.getSessionRosterNames(session),
        );
      throw e;
    }

    await this.sessionRepository.save(session);

    return toDto(
      session,
      player,
      'registered',
      playDate,
      await this.getSessionRosterNames(session),
    );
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

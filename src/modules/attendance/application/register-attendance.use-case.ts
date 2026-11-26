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

const toDto = (
  session: Session,
  player: Player,
  status: RegisterAttendanceResult['status'],
  playDate: string,
  players: Player[],
): RegisterAttendanceResult => ({
  status,
  playerName: player.displayName,
  position: session.roster.findIndex((a) => a.id.value === player.id.value) + 1,
  playDate,
  roster: session.roster.map(
    (a) => players.find((p) => p.id.equals(a.id))?.displayName ?? '',
  ),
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
  ) {}

  async execute(
    input: RegisterAttendanceInput,
  ): Promise<RegisterAttendanceResult> {
    let existing: Player | null;
    let player: Player;
    if (input.kind === 'self') {
      existing = await this.playerRepository.findByGroupAndLineUserId(
        input.groupId,
        input.lineUserId!,
      );
      player =
        existing ??
        Player.createMember({
          id: this.playerIdGenerator.next(),
          groupId: input.groupId,
          displayName: input.name,
          lineUserId: input.lineUserId!,
          now: input.now,
        });
    } else {
      existing = await this.playerRepository.findGuestByName(
        input.groupId,
        input.name,
      );
      player =
        existing ??
        Player.createGuest({
          id: this.playerIdGenerator.next(),
          groupId: input.groupId,
          displayName: input.name,
          now: input.now,
        });
    }

    if (!existing) {
      await this.playerRepository.save(player);
    }

    const week = PLAY_SCHEDULE.sessionWeekFor(input.now);
    const sessionId = SessionId.of(input.groupId, week);
    const playDate = PLAY_SCHEDULE.playDateOf(week);

    const session =
      (await this.sessionRepository.findById(sessionId)) ??
      Session.open(sessionId, input.now);

    try {
      session.register(player.id, input.now);
    } catch (e) {
      if (e instanceof AlreadyRegisteredError)
        return toDto(session, player, 'already-registered', playDate, []);
      throw e;
    }

    const allPlayers = await this.playerRepository.findAllByIds(
      session.roster.map((a) => a.id),
    );
    await this.sessionRepository.save(session);

    return toDto(session, player, 'registered', playDate, allPlayers);
  }
}

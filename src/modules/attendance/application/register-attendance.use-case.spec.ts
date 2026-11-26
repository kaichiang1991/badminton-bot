import { RegisterAttendanceInput } from './register-attendance.input.js';
import { SessionRepository } from '../domain/ports/session.repository.js';
import { UseCase } from '../../../shared/application/index.js';
import { InMemorySessionRepository } from '../infrastructure/in-memory-session.repository.js';
import { PlayerRepository } from '../domain/ports/player.repository.js';
import { InMemoryPlayerRepository } from '../infrastructure/in-memory-player.repository.js';
import { PlayerIdGenerator } from './ports/player-id-generator.js';
import { PlayerId } from '../domain/player-id.js';
import { Player } from '../domain/player.js';
import { SessionId } from '../domain/session-id.js';
import { WeekOf } from '../domain/week-of.js';
import { Session } from '../domain/session.js';
import { PLAY_SCHEDULE } from '../domain/play-schedule.js';
import { RegisterAttendanceResult } from './register-attendance.result.js';
import { AlreadyRegisteredError } from '../domain/session-errors.js';
import { Attendance } from '../domain/attendance.js';

const toDto = (
  session: Session,
  player: Player,
  status: RegisterAttendanceResult['status'],
): RegisterAttendanceResult => ({
  status,
  playerName: player.displayName,
  position: session.roster.findIndex((a) => a.id.value === player.id.value) + 1,
});

class RegisterAttendanceUseCase implements UseCase<
  RegisterAttendanceInput,
  any
> {
  constructor(
    private readonly sessionRepository: SessionRepository,
    private readonly playerRepository: PlayerRepository,
    private readonly playerIdGenerator: PlayerIdGenerator,
  ) {}

  async execute(input: RegisterAttendanceInput) {
    let existing: Player | null = null;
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

    const sessionId = SessionId.of(
      input.groupId,
      PLAY_SCHEDULE.sessionWeekFor(input.now),
    );

    const session =
      (await this.sessionRepository.findById(sessionId)) ??
      Session.open(sessionId, input.now);

    try {
      session.register(player!.id, input.now);
    } catch (e) {
      if (e instanceof AlreadyRegisteredError)
        return toDto(session, player!, 'already-registered');
      throw e;
    }

    await this.sessionRepository.save(session);

    return toDto(session, player!, 'registered');
  }
}

const NOW = new Date('2026-11-25T04:00:00Z'); // 台北週三 12:00，2026-W48
const THURSDAY = new Date('2026-11-25T16:00:00Z'); // UTC 仍是週三，台北已是週四 00:00
const input = (kind: RegisterAttendanceInput['kind'], now: Date = NOW) =>
  kind === 'self'
    ? RegisterAttendanceInput.self({
        groupId: 'G1',
        lineUserId: 'L1',
        displayName: 'MemberName',
        now,
      })
    : RegisterAttendanceInput.guest({
        groupId: 'G1',
        guestName: 'Guest',
        now,
      });

class FixedPlayerIdGenerator extends PlayerIdGenerator {
  private seq = 0;
  next() {
    return PlayerId.of(`P${++this.seq}`);
  }
}

describe('RegisterAttendanceUseCase', () => {
  describe('Self Registration', () => {
    it('creates a member when player does not exist', async () => {
      const playerRepository = InMemoryPlayerRepository.empty();
      const useCase = new RegisterAttendanceUseCase(
        InMemorySessionRepository.empty(),
        playerRepository,
        new FixedPlayerIdGenerator(),
      );

      await useCase.execute(input('self'));

      expect(
        await playerRepository.findByGroupAndLineUserId('G1', 'L1'),
      ).toMatchObject({
        id: PlayerId.of('P1'),
        groupId: 'G1',
        displayName: 'MemberName',
        lineUserId: 'L1',
      });
    });

    it('reuses the existing member when player already exists', async () => {
      const existingPlayer = Player.restore({
        id: PlayerId.of('P1'),
        groupId: 'G1',
        displayName: 'MemberName',
        lineUserId: 'L1',
      });
      const playerRepository = InMemoryPlayerRepository.with(existingPlayer);
      const save = vi.spyOn(playerRepository, 'save');
      const playerIdGenerator = new FixedPlayerIdGenerator();
      const next = vi.spyOn(playerIdGenerator, 'next');

      const useCase = new RegisterAttendanceUseCase(
        InMemorySessionRepository.empty(),
        playerRepository,
        playerIdGenerator,
      );

      await useCase.execute(input('self'));

      expect(next).not.toHaveBeenCalled();
      expect(save).not.toHaveBeenCalled();
    });
  });

  describe('Guest Registration', () => {
    it('creates a guest when player does not exist', async () => {
      const playerRepository = InMemoryPlayerRepository.empty();
      const useCase = new RegisterAttendanceUseCase(
        InMemorySessionRepository.empty(),
        playerRepository,
        new FixedPlayerIdGenerator(),
      );

      await useCase.execute(input('guest'));

      expect(
        await playerRepository.findGuestByName('G1', 'Guest'),
      ).toMatchObject({
        id: PlayerId.of('P1'),
        groupId: 'G1',
        displayName: 'Guest',
      });
    });

    it('reuses the duplicate name guest when player already exists', async () => {
      const playerRepository = InMemoryPlayerRepository.with(
        Player.restore({
          id: PlayerId.of('P1'),
          groupId: 'G1',
          displayName: 'Guest',
          lineUserId: null,
        }),
      );
      const save = vi.spyOn(playerRepository, 'save');

      const playerIdGenerator = new FixedPlayerIdGenerator();
      const next = vi.spyOn(playerIdGenerator, 'next');

      const useCase = new RegisterAttendanceUseCase(
        InMemorySessionRepository.empty(),
        playerRepository,
        playerIdGenerator,
      );

      await useCase.execute(input('guest'));

      expect(next).not.toHaveBeenCalled();
      expect(save).not.toHaveBeenCalled();
    });

    // 已知問題：guest 和 member 同名時會是兩個 Player（見 attendance/README.md）
    it('creates a separate guest when a member has the same name', async () => {
      const playerRepository = InMemoryPlayerRepository.with(
        Player.restore({
          id: PlayerId.of('P-member'),
          groupId: 'G1',
          displayName: 'Guest',
          lineUserId: 'L9',
        }),
      );
      const sessionRepository = InMemorySessionRepository.empty();
      const useCase = new RegisterAttendanceUseCase(
        sessionRepository,
        playerRepository,
        new FixedPlayerIdGenerator(),
      );

      await useCase.execute(input('guest'));

      expect(
        await playerRepository.findGuestByName('G1', 'Guest'),
      ).toMatchObject({
        id: PlayerId.of('P1'),
        lineUserId: null,
      });
      const session = await sessionRepository.findById(
        SessionId.of('G1', WeekOf.parse('2026-W48')),
      );
      expect(session?.roster.map((a) => a.id.value)).toEqual(['P1']);
    });
  });

  describe('session', () => {
    it('creates a session and register when no session exists', async () => {
      const sessionRepository = InMemorySessionRepository.empty();
      const useCase = new RegisterAttendanceUseCase(
        sessionRepository,
        InMemoryPlayerRepository.empty(),
        new FixedPlayerIdGenerator(),
      );

      const result = await useCase.execute(input('self'));
      expect(result).toEqual({
        status: 'registered',
        playerName: 'MemberName',
        position: 1,
      });
      const session = await sessionRepository.findById(
        SessionId.of('G1', WeekOf.parse('2026-W48')),
      );
      expect(session?.roster.map((attendance) => attendance.id.value)).toEqual([
        'P1',
      ]);
    });

    it('registers to next week session from Thursday in Taipei', async () => {
      const sessionRepository = InMemorySessionRepository.empty();
      const useCase = new RegisterAttendanceUseCase(
        sessionRepository,
        InMemoryPlayerRepository.empty(),
        new FixedPlayerIdGenerator(),
      );

      await useCase.execute(input('self', THURSDAY));

      const nextWeek = await sessionRepository.findById(
        SessionId.of('G1', WeekOf.parse('2026-W49')),
      );
      const thisWeek = await sessionRepository.findById(
        SessionId.of('G1', WeekOf.parse('2026-W48')),
      );
      expect(nextWeek?.roster.map((attendance) => attendance.id.value)).toEqual(
        ['P1'],
      );
      expect(thisWeek).toBeNull();
    });

    it('returns already-registered when player is already in session', async () => {
      const existingPlayer = Player.restore({
        id: PlayerId.of('P1'),
        groupId: 'G1',
        displayName: 'MemberName',
        lineUserId: 'L1',
      });
      const sessionId = SessionId.of('G1', WeekOf.parse('2026-W48'));
      const existingSession = Session.open(sessionId, NOW);
      existingSession.register(PlayerId.of('P1'), NOW);
      const sessionRepository = InMemorySessionRepository.with(existingSession);
      const save = vi.spyOn(sessionRepository, 'save');

      const useCase = new RegisterAttendanceUseCase(
        sessionRepository,
        InMemoryPlayerRepository.with(existingPlayer),
        new FixedPlayerIdGenerator(),
      );

      const result = await useCase.execute(input('self'));
      expect(save).not.toHaveBeenCalled();
      expect(result).toEqual({
        status: 'already-registered',
        playerName: 'MemberName',
        position: 1,
      });

      const session = await sessionRepository.findById(sessionId);
      expect(session?.roster.map((attendance) => attendance.id.value)).toEqual([
        'P1',
      ]);
    });

    it('returns registered when existing member is not yet in session', async () => {
      const existingPlayer = Player.restore({
        id: PlayerId.of('P1'),
        groupId: 'G1',
        displayName: 'MemberName',
        lineUserId: 'L1',
      });
      const useCase = new RegisterAttendanceUseCase(
        InMemorySessionRepository.empty(),
        InMemoryPlayerRepository.with(existingPlayer),
        new FixedPlayerIdGenerator(),
      );

      const result = await useCase.execute(input('self'));

      expect(result).toEqual({
        status: 'registered',
        playerName: 'MemberName',
        position: 1,
      });
    });

    it('appends to existing session with other players', async () => {
      const sessionId = SessionId.of('G1', WeekOf.parse('2026-W48'));
      const sessionRepository = InMemorySessionRepository.with(
        Session.restore({
          id: sessionId,
          attendances: [
            Attendance.of(PlayerId.of('P0'), new Date('2026-11-24T04:00:00Z')),
          ],
        }),
      );
      const useCase = new RegisterAttendanceUseCase(
        sessionRepository,
        InMemoryPlayerRepository.empty(),
        new FixedPlayerIdGenerator(),
      );

      const result = await useCase.execute(input('self'));

      expect(result).toMatchObject({ status: 'registered', position: 2 });
      const session = await sessionRepository.findById(sessionId);
      expect(session?.roster.map((a) => a.id.value)).toEqual(['P0', 'P1']);
    });
  });
});

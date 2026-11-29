import { RegisterAttendanceInput } from './register-attendance.input.js';
import { RegisterAttendanceUseCase } from './register-attendance.use-case.js';
import { InMemorySessionRepository } from '../../infrastructure/in-memory-session.repository.js';
import { InMemoryPlayerRepository } from '../../infrastructure/in-memory-player.repository.js';
import { PlayerIdGenerator } from '../ports/player-id-generator.js';
import { PlayerId } from '../../domain/player-id.js';
import { Player } from '../../domain/player.js';
import { SessionId } from '../../domain/session-id.js';
import { WeekOf } from '../../domain/week-of.js';
import { Session } from '../../domain/session.js';
import { Attendance } from '../../domain/attendance.js';
import { CurrentSessionResolver } from '../current-session-resolver.js';
import { RosterAssembler } from '../roster-assembler.js';
import { InMemorySeasonRepository } from '../../infrastructure/in-memory-season.repository.js';
import { Season } from '../../domain/season.js';
import { SeasonId } from '../../domain/season-id.js';
import { SessionRepository } from '../../domain/ports/session.repository.js';
import { PlayerRepository } from '../../domain/ports/player.repository.js';
import { SeasonRepository } from '../../domain/ports/season.repository.js';

const NOW = new Date('2026-11-25T04:00:00Z'); // 台北週三 12:00，2026-W48
const THURSDAY = new Date('2026-11-25T16:00:00Z'); // UTC 仍是週三，台北已是週四 00:00
const input = (
  kind: RegisterAttendanceInput['target']['kind'],
  now: Date = NOW,
) =>
  kind === 'self'
    ? RegisterAttendanceInput.self({
        groupId: 'G1',
        lineUserId: 'L1',
        displayName: 'MemberName',
        now,
      })
    : RegisterAttendanceInput.proxy({
        groupId: 'G1',
        name: 'Guest',
        now,
      });

const guest = (id: string, displayName: string) =>
  Player.restore({
    id: PlayerId.of(id),
    groupId: 'G1',
    displayName,
    lineUserId: null,
  });

class FixedPlayerIdGenerator extends PlayerIdGenerator {
  private seq = 0;
  next() {
    return PlayerId.of(`P${++this.seq}`);
  }
}

/**
 * resolver 和 use case 必須共用同一個 sessionRepository：
 * resolver 開場存進去的場次，use case 之後要在同一份上存檔。
 */
const createUseCase = (
  sessionRepository: SessionRepository,
  playerRepository: PlayerRepository,
  playerIdGenerator: PlayerIdGenerator,
  seasonRepository: SeasonRepository = InMemorySeasonRepository.empty(),
) =>
  new RegisterAttendanceUseCase(
    sessionRepository,
    playerRepository,
    playerIdGenerator,
    new CurrentSessionResolver(sessionRepository, seasonRepository),
    new RosterAssembler(playerRepository),
  );

describe('RegisterAttendanceUseCase', () => {
  describe('Self Registration', () => {
    it('creates a member when player does not exist', async () => {
      const playerRepository = InMemoryPlayerRepository.empty();
      const useCase = createUseCase(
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

      const useCase = createUseCase(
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
      const useCase = createUseCase(
        InMemorySessionRepository.empty(),
        playerRepository,
        new FixedPlayerIdGenerator(),
      );

      await useCase.execute(input('proxy'));

      expect(
        await playerRepository.findUnlinkedByName('G1', 'Guest'),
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

      const useCase = createUseCase(
        InMemorySessionRepository.empty(),
        playerRepository,
        playerIdGenerator,
      );

      await useCase.execute(input('proxy'));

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
      const useCase = createUseCase(
        sessionRepository,
        playerRepository,
        new FixedPlayerIdGenerator(),
      );

      await useCase.execute(input('proxy'));

      expect(
        await playerRepository.findUnlinkedByName('G1', 'Guest'),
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
      const useCase = createUseCase(
        sessionRepository,
        InMemoryPlayerRepository.empty(),
        new FixedPlayerIdGenerator(),
      );

      const result = await useCase.execute(input('self'));
      expect(result).toEqual({
        status: 'registered',
        playerName: 'MemberName',
        position: 1,
        playDate: '2026-11-25',
        roster: [{ name: 'MemberName', walkIn: false }],
        absentees: [],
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
      const useCase = createUseCase(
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

      const useCase = createUseCase(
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
        playDate: '2026-11-25',
        roster: [{ name: 'MemberName', walkIn: false }],
        absentees: [],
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
      const useCase = createUseCase(
        InMemorySessionRepository.empty(),
        InMemoryPlayerRepository.with(existingPlayer),
        new FixedPlayerIdGenerator(),
      );

      const result = await useCase.execute(input('self'));

      expect(result).toEqual({
        status: 'registered',
        playerName: 'MemberName',
        position: 1,
        playDate: '2026-11-25',
        roster: [{ name: 'MemberName', walkIn: false }],
        absentees: [],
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
      const useCase = createUseCase(
        sessionRepository,
        InMemoryPlayerRepository.with(guest('P0', 'Earlier')),
        new FixedPlayerIdGenerator(),
      );

      const result = await useCase.execute(input('self'));

      expect(result).toMatchObject({ status: 'registered', position: 2 });
      const session = await sessionRepository.findById(sessionId);
      expect(session?.roster.map((a) => a.id.value)).toEqual(['P0', 'P1']);
    });
  });

  describe('roster', () => {
    const sessionId = SessionId.of('G1', WeekOf.parse('2026-W48'));
    const at = (iso: string) => new Date(iso);

    it('lists everyone in registration order, not repository order', async () => {
      // repository 裡的順序和報名順序相反
      const playerRepository = InMemoryPlayerRepository.with(
        guest('P8', 'Second'),
        guest('P9', 'First'),
      );
      const useCase = createUseCase(
        InMemorySessionRepository.with(
          Session.restore({
            id: sessionId,
            attendances: [
              Attendance.of(PlayerId.of('P9'), at('2026-11-23T04:00:00Z')),
              Attendance.of(PlayerId.of('P8'), at('2026-11-24T04:00:00Z')),
            ],
          }),
        ),
        playerRepository,
        new FixedPlayerIdGenerator(),
      );

      const result = await useCase.execute(input('self'));

      expect(result).toMatchObject({
        position: 3,
        roster: [
          { name: 'First', walkIn: false },
          { name: 'Second', walkIn: false },
          { name: 'MemberName', walkIn: false },
        ],
        absentees: [],
      });
    });

    it('still lists everyone when the player is already registered', async () => {
      const member = Player.restore({
        id: PlayerId.of('P1'),
        groupId: 'G1',
        displayName: 'MemberName',
        lineUserId: 'L1',
      });
      const useCase = createUseCase(
        InMemorySessionRepository.with(
          Session.restore({
            id: sessionId,
            attendances: [
              Attendance.of(PlayerId.of('P1'), at('2026-11-23T04:00:00Z')),
              Attendance.of(PlayerId.of('P9'), at('2026-11-24T04:00:00Z')),
            ],
          }),
        ),
        InMemoryPlayerRepository.with(guest('P9', 'Friend'), member),
        new FixedPlayerIdGenerator(),
      );

      const result = await useCase.execute(input('self'));

      expect(result).toMatchObject({
        status: 'already-registered',
        roster: [
          { name: 'MemberName', walkIn: false },
          { name: 'Friend', walkIn: false },
        ],
        absentees: [],
      });
    });

    it('throws when the session has a player that does not exist', async () => {
      const useCase = createUseCase(
        InMemorySessionRepository.with(
          Session.restore({
            id: sessionId,
            attendances: [
              Attendance.of(PlayerId.of('GONE'), at('2026-11-23T04:00:00Z')),
            ],
          }),
        ),
        InMemoryPlayerRepository.empty(),
        new FixedPlayerIdGenerator(),
      );

      await expect(useCase.execute(input('self'))).rejects.toThrow(
        'Player not found: GONE',
      );
    });
  });

  describe('Season', () => {
    const w = (week: string) => WeekOf.parse(week);
    // id 用 P8 / P9，避開 FixedPlayerIdGenerator 會發的 P1
    const seasonMember = (
      id: string,
      overrides: Partial<Parameters<typeof Player.restore>[0]> = {},
    ): Player =>
      Player.restore({
        id: PlayerId.of(id),
        groupId: 'G1',
        displayName: `Season${id}`,
        lineUserId: `L-${id}`,
        ...overrides,
      });

    const seasonWith = (
      overrides: Partial<Parameters<typeof Season.restore>[0]> = {},
    ): Season =>
      Season.restore({
        id: SeasonId.of('S1'),
        groupId: 'G1',
        firstWeek: WeekOf.parse('2026-W48'),
        count: 3,
        memberIds: [],
        pausedWeeks: [],
        ...overrides,
      });

    it('registers season members first when a walk-in opens the session', async () => {
      const sessionRepository = InMemorySessionRepository.empty();
      const useCase = createUseCase(
        sessionRepository,
        InMemoryPlayerRepository.with(
          seasonMember('P8', { displayName: 'SeasonA' }),
          seasonMember('P9', { displayName: 'SeasonB' }),
        ),
        new FixedPlayerIdGenerator(),
        InMemorySeasonRepository.with(
          seasonWith({ memberIds: ['P8', 'P9'].map(PlayerId.of) }),
        ),
      );

      const result = await useCase.execute(input('proxy'));

      expect(result).toEqual({
        status: 'registered',
        playerName: 'Guest',
        position: 3,
        playDate: '2026-11-25',
        roster: [
          { name: 'SeasonA', walkIn: false },
          { name: 'SeasonB', walkIn: false },
          { name: 'Guest', walkIn: true },
        ],
        absentees: [],
      });
    });

    it('registers season members first when a line user opens the session', async () => {
      const sessionRepository = InMemorySessionRepository.empty();
      const useCase = createUseCase(
        sessionRepository,
        InMemoryPlayerRepository.with(
          seasonMember('P8', { displayName: 'SeasonA' }),
          seasonMember('P9', { displayName: 'SeasonB' }),
        ),
        new FixedPlayerIdGenerator(),
        InMemorySeasonRepository.with(
          seasonWith({ memberIds: ['P8', 'P9'].map(PlayerId.of) }),
        ),
      );

      const result = await useCase.execute(input('self'));

      expect(result).toEqual({
        status: 'registered',
        playerName: 'MemberName',
        position: 3,
        playDate: '2026-11-25',
        roster: [
          { name: 'SeasonA', walkIn: false },
          { name: 'SeasonB', walkIn: false },
          { name: 'MemberName', walkIn: true },
        ],
        absentees: [],
      });
    });

    it('season members opens the session', async () => {
      const sessionRepository = InMemorySessionRepository.empty();
      const useCase = createUseCase(
        sessionRepository,
        InMemoryPlayerRepository.with(
          seasonMember('L1', { displayName: 'MemberName', lineUserId: 'L1' }),
        ),
        new FixedPlayerIdGenerator(),
        InMemorySeasonRepository.with(
          seasonWith({ memberIds: ['L1'].map(PlayerId.of) }),
        ),
      );

      const result = await useCase.execute(input('self'));

      expect(result).toMatchObject({
        status: 'registered',
        playerName: 'MemberName',
        position: 1,
        playDate: '2026-11-25',
        roster: [{ name: 'MemberName', walkIn: false }],
        absentees: [],
      });
    });

    it('registers season members to opened session', async () => {
      const player = seasonMember('P1', {
        lineUserId: 'L1',
        displayName: 'MemberName',
      });
      const useCase = createUseCase(
        InMemorySessionRepository.with(
          Session.open(SessionId.of('G1', w('2026-W48')), NOW, [player.id]),
        ),
        InMemoryPlayerRepository.with(player),
        new FixedPlayerIdGenerator(),
        InMemorySeasonRepository.with(
          seasonWith({ memberIds: [PlayerId.of('P1')] }),
        ),
      );

      const result = await useCase.execute(input('self'));
      expect(result).toMatchObject({
        status: 'already-registered',
        playerName: 'MemberName',
        position: 1,
        playDate: '2026-11-25',
        roster: [{ name: 'MemberName', walkIn: false }],
        absentees: [],
      });
    });

    it('lists a season member before walk-ins who registered earlier', async () => {
      const member = seasonMember('P8', {
        lineUserId: 'L1',
        displayName: 'MemberName',
      });
      const walkIn = guest('P9', 'Earlier');
      // 場次已經有臨打，季租成員不在名單上（請假後再 +1）
      const session = Session.open(SessionId.of('G1', w('2026-W48')), NOW);
      session.register(walkIn.id, NOW);
      const useCase = createUseCase(
        InMemorySessionRepository.with(session),
        InMemoryPlayerRepository.with(member, walkIn),
        new FixedPlayerIdGenerator(),
        InMemorySeasonRepository.with(seasonWith({ memberIds: [member.id] })),
      );

      const result = await useCase.execute(input('self'));

      expect(result).toEqual({
        status: 'registered',
        playerName: 'MemberName',
        position: 1,
        playDate: '2026-11-25',
        roster: [
          { name: 'MemberName', walkIn: false },
          { name: 'Earlier', walkIn: true },
        ],
        absentees: [],
      });
    });

    it('registers at pause week', async () => {
      const useCase = createUseCase(
        InMemorySessionRepository.empty(),
        InMemoryPlayerRepository.empty(),
        new FixedPlayerIdGenerator(),
        InMemorySeasonRepository.with(
          seasonWith({ pausedWeeks: [w('2026-W48')] }),
        ),
      );

      const result = await useCase.execute(input('self'));
      expect(result).toEqual({
        status: 'paused',
        playDate: '2026-11-25',
        roster: [],
      });
    });

    it("registers at pause week won't create player", async () => {
      const playerRepository = InMemoryPlayerRepository.empty();
      const useCase = createUseCase(
        InMemorySessionRepository.empty(),
        playerRepository,
        new FixedPlayerIdGenerator(),
        InMemorySeasonRepository.with(
          seasonWith({ pausedWeeks: [w('2026-W48')] }),
        ),
      );

      await useCase.execute(input('self'));

      expect(
        await playerRepository.findByGroupAndLineUserId('G1', 'L1'),
      ).toBeNull();
    });

    it('does not auto-register season members before the first week', async () => {
      const useCase = createUseCase(
        InMemorySessionRepository.empty(),
        InMemoryPlayerRepository.with(seasonMember('P8')),
        new FixedPlayerIdGenerator(),
        InMemorySeasonRepository.with(
          seasonWith({
            firstWeek: w('2026-W48'),
            memberIds: [PlayerId.of('P8')],
          }),
        ),
      );

      const result = await useCase.execute(
        input('self', new Date('2026-11-18T04:00:00Z')),
      );

      expect(result).toEqual({
        status: 'registered',
        playerName: 'MemberName',
        position: 1,
        playDate: '2026-11-18',
        roster: [{ name: 'MemberName', walkIn: false }],
        absentees: [],
      });
    });
  });
});

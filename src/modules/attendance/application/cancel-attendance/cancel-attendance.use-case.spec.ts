import { CancelAttendanceInput } from './cancel-attendance.input.js';
import { InMemorySessionRepository } from '../../infrastructure/in-memory-session.repository.js';
import { InMemoryPlayerRepository } from '../../infrastructure/in-memory-player.repository.js';
import { Session } from '../../domain/session.js';
import { SessionId } from '../../domain/session-id.js';
import { WeekOf } from '../../domain/week-of.js';
import { Player } from '../../domain/player.js';
import { PlayerId } from '../../domain/player-id.js';
import { Attendance } from '../../domain/attendance.js';
import { CancelAttendanceUseCase } from './cancel-attendance.use-case.js';
import { CurrentSessionResolver } from '../current-session-resolver.js';
import { RosterAssembler } from '../roster-assembler.js';
import { InMemorySeasonRepository } from '../../infrastructure/in-memory-season.repository.js';
import { SessionRepository } from '../../domain/ports/session.repository.js';
import { PlayerRepository } from '../../domain/ports/player.repository.js';
import { SeasonRepository } from '../../domain/ports/season.repository.js';
import { Season } from '../../domain/season.js';
import { SeasonId } from '../../domain/season-id.js';

const NOW = new Date('2026-11-25T04:00:00Z');
const input = (kind: CancelAttendanceInput['target']['kind']) =>
  kind === 'self'
    ? CancelAttendanceInput.self({
        groupId: 'G1',
        lineUserId: 'L1',
        now: NOW,
      })
    : CancelAttendanceInput.proxy({
        groupId: 'G1',
        name: 'Guest',
        now: NOW,
      });

let useCase: CancelAttendanceUseCase;
const sessionWithNoRoster = Session.open(
  SessionId.of('G1', WeekOf.parse('2026-W48')),
  NOW,
);
const memberPlayer = Player.createWithLineUser({
  id: PlayerId.of('P1'),
  groupId: 'G1',
  displayName: 'Member',
  lineUserId: 'L1',
  now: NOW,
});
const guestPlayer = Player.createByName({
  id: PlayerId.of('P2'),
  groupId: 'G1',
  displayName: 'Guest',
  now: NOW,
});

/**
 * resolver 和 use case 必須共用同一個 sessionRepository：
 * resolver 開場存進去的場次，use case 之後要在同一份上存檔。
 */
const createUseCase = (
  sessionRepository: SessionRepository,
  playerRepository: PlayerRepository,
  seasonRepository: SeasonRepository = InMemorySeasonRepository.empty(),
) =>
  new CancelAttendanceUseCase(
    sessionRepository,
    playerRepository,
    new CurrentSessionResolver(sessionRepository, seasonRepository),
    new RosterAssembler(playerRepository),
  );

describe('CancelAttendanceUseCase', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("returns 'not-registered' when the player hasn't registered", async () => {
    useCase = createUseCase(
      InMemorySessionRepository.with(sessionWithNoRoster),
      InMemoryPlayerRepository.empty(),
    );

    const result = await useCase.execute(input('self'));

    expect(result).toMatchObject({
      status: 'not-registered',
      playDate: '2026-11-25',
      roster: [],
    });
  });

  it("uses the name from the command as playerName when the guest doesn't exist", async () => {
    useCase = createUseCase(
      InMemorySessionRepository.with(sessionWithNoRoster),
      InMemoryPlayerRepository.empty(),
    );

    const result = await useCase.execute(input('proxy'));

    expect(result).toMatchObject({
      status: 'not-registered',
      playerName: 'Guest',
      roster: [],
    });
  });

  it("returns 'canceled' and roster after canceling when player(member) has registered", async () => {
    useCase = createUseCase(
      InMemorySessionRepository.with(
        Session.restore({
          id: SessionId.of('G1', WeekOf.parse('2026-W48')),
          attendances: [Attendance.of(memberPlayer.id, NOW)],
        }),
      ),
      InMemoryPlayerRepository.with(memberPlayer),
    );

    const result = await useCase.execute(input('self'));

    expect(result).toMatchObject({
      status: 'canceled',
      playerName: memberPlayer.displayName,
      roster: [],
    });
  });

  it("returns 'canceled' and roster after canceling when player(guest) has registered", async () => {
    useCase = createUseCase(
      InMemorySessionRepository.with(
        Session.restore({
          id: SessionId.of('G1', WeekOf.parse('2026-W48')),
          attendances: [Attendance.of(guestPlayer.id, NOW)],
        }),
      ),
      InMemoryPlayerRepository.with(guestPlayer),
    );

    const result = await useCase.execute(input('proxy'));

    expect(result).toMatchObject({
      status: 'canceled',
      playerName: guestPlayer.displayName,
      roster: [],
    });
  });

  it('returns remain roster after canceling', async () => {
    useCase = createUseCase(
      InMemorySessionRepository.with(
        Session.restore({
          id: SessionId.of('G1', WeekOf.parse('2026-W48')),
          attendances: [
            Attendance.of(memberPlayer.id, NOW),
            Attendance.of(guestPlayer.id, NOW),
          ],
        }),
      ),
      InMemoryPlayerRepository.with(memberPlayer, guestPlayer),
    );

    const result = await useCase.execute(input('self'));

    expect(result.status).toBe('canceled');
    expect(result.roster).toEqual([
      { name: guestPlayer.displayName, walkIn: false },
    ]);
  });

  it("returns 'not-registered' when the player exists but is not in this week's roster", async () => {
    const sessionRepository = InMemorySessionRepository.with(
      Session.restore({
        id: SessionId.of('G1', WeekOf.parse('2026-W48')),
        attendances: [Attendance.of(guestPlayer.id, NOW)],
      }),
    );
    const save = vi.spyOn(sessionRepository, 'save');
    useCase = createUseCase(
      sessionRepository,
      InMemoryPlayerRepository.with(memberPlayer, guestPlayer),
    );

    const result = await useCase.execute(input('self'));

    expect(result).toMatchObject({
      status: 'not-registered',
      playerName: memberPlayer.displayName,
      roster: [{ name: guestPlayer.displayName, walkIn: false }],
      absentees: [],
    });
    expect(save).not.toHaveBeenCalled();
  });

  it("returns 'not-registered' with empty roster when the player exists but this week's session hasn't been opened", async () => {
    const sessionRepository = InMemorySessionRepository.empty();
    useCase = createUseCase(
      sessionRepository,
      InMemoryPlayerRepository.with(memberPlayer),
    );

    const result = await useCase.execute(input('self'));

    expect(result.status).toBe('not-registered');
    expect(result.roster).toEqual([]);
    expect(
      await sessionRepository.findById(
        SessionId.of('G1', WeekOf.parse('2026-W48')),
      ),
    ).not.toBeNull();
  });

  it("opens this week's session when it doesn't exist", async () => {
    const open = vi.spyOn(Session, 'open');
    useCase = createUseCase(
      InMemorySessionRepository.empty(),
      InMemoryPlayerRepository.with(memberPlayer),
    );

    await useCase.execute(input('self'));

    expect(open).toHaveBeenCalled();
  });

  describe('Season', () => {
    const w = (week: string): WeekOf => WeekOf.parse(week);

    const seasonMember = (
      overrides: Partial<Parameters<typeof Player.restore>[0]> = {},
    ) =>
      Player.restore({
        id: PlayerId.of('P1'),
        displayName: 'Member',
        groupId: 'G1',
        lineUserId: 'L1',
        ...overrides,
      });

    const seasonWith = (
      overrides: Partial<Parameters<typeof Season.restore>[0]> = {},
    ) =>
      Season.restore({
        id: SeasonId.of('S1'),
        groupId: 'G1',
        firstWeek: w('2026-W48'),
        count: 3,
        memberIds: [],
        pausedWeeks: [],
        ...overrides,
      });

    it('cancels a season member before anyone registers', async () => {
      useCase = createUseCase(
        InMemorySessionRepository.empty(),
        InMemoryPlayerRepository.with(
          seasonMember({ id: PlayerId.of('P1'), lineUserId: 'L1' }),
          seasonMember({
            id: PlayerId.of('P2'),
            lineUserId: 'L2',
            displayName: 'Player2',
          }),
        ),
        InMemorySeasonRepository.with(
          seasonWith({ memberIds: ['P1', 'P2'].map(PlayerId.of) }),
        ),
      );

      const result = await useCase.execute(input('self'));

      expect(result.roster).toEqual([{ name: 'Player2', walkIn: false }]);
    });

    const rosterIdsOf = async (
      sessionRepository: SessionRepository,
      week = '2026-W48',
    ) => {
      const session = await sessionRepository.findById(
        SessionId.of('G1', w(week)),
      );
      return session?.roster.map((a) => a.id.value) ?? null;
    };

    it('lists the season member as absent after they cancel', async () => {
      useCase = createUseCase(
        InMemorySessionRepository.empty(),
        InMemoryPlayerRepository.with(
          seasonMember({ id: PlayerId.of('P1'), lineUserId: 'L1' }),
          seasonMember({
            id: PlayerId.of('P2'),
            lineUserId: 'L2',
            displayName: 'Player2',
          }),
        ),
        InMemorySeasonRepository.with(
          seasonWith({ memberIds: ['P1', 'P2'].map(PlayerId.of) }),
        ),
      );

      const result = await useCase.execute(input('self'));

      expect(result).toEqual({
        status: 'canceled',
        playerName: 'Member',
        playDate: '2026-11-25',
        roster: [{ name: 'Player2', walkIn: false }],
        absentees: ['Member'],
      });
    });

    it('keeps the season members when a non-member cancels on a new session', async () => {
      const sessionRepository = InMemorySessionRepository.empty();
      useCase = createUseCase(
        sessionRepository,
        InMemoryPlayerRepository.with(seasonMember(), guestPlayer),
        InMemorySeasonRepository.with(
          seasonWith({ memberIds: [PlayerId.of('P1')] }),
        ),
      );

      const result = await useCase.execute(input('proxy'));

      expect(result).toEqual({
        status: 'not-registered',
        playerName: 'Guest',
        playDate: '2026-11-25',
        roster: [{ name: 'Member', walkIn: false }],
        absentees: [],
      });
      // 開場由 resolver 存檔：use case 沒存，帶季租成員的新場次也要留著
      expect(await rosterIdsOf(sessionRepository)).toEqual(['P1']);
    });

    it("opens the session with season members when the player doesn't exist", async () => {
      const sessionRepository = InMemorySessionRepository.empty();
      useCase = createUseCase(
        sessionRepository,
        InMemoryPlayerRepository.with(
          seasonMember({ id: PlayerId.of('P8'), lineUserId: 'L8' }),
        ),
        InMemorySeasonRepository.with(
          seasonWith({ memberIds: [PlayerId.of('P8')] }),
        ),
      );

      const result = await useCase.execute(input('self'));

      expect(result).toEqual({
        status: 'not-registered',
        playerName: null,
        playDate: '2026-11-25',
        roster: [{ name: 'Member', walkIn: false }],
        absentees: [],
      });
      expect(await rosterIdsOf(sessionRepository)).toEqual(['P8']);
    });

    it("returns 'paused' on a paused week", async () => {
      useCase = createUseCase(
        InMemorySessionRepository.empty(),
        InMemoryPlayerRepository.with(seasonMember()),
        InMemorySeasonRepository.with(
          seasonWith({
            memberIds: [PlayerId.of('P1')],
            pausedWeeks: [w('2026-W48')],
          }),
        ),
      );

      const result = await useCase.execute(input('self'));

      expect(result).toEqual({
        status: 'paused',
        playDate: '2026-11-25',
        roster: [],
      });
    });

    it("doesn't open a session on a paused week", async () => {
      const sessionRepository = InMemorySessionRepository.empty();
      useCase = createUseCase(
        sessionRepository,
        InMemoryPlayerRepository.with(seasonMember()),
        InMemorySeasonRepository.with(
          seasonWith({
            memberIds: [PlayerId.of('P1')],
            pausedWeeks: [w('2026-W48')],
          }),
        ),
      );

      await useCase.execute(input('self'));

      expect(await rosterIdsOf(sessionRepository)).toBeNull();
    });

    it('keeps the attendance when the paused week already has a session', async () => {
      const sessionRepository = InMemorySessionRepository.with(
        Session.restore({
          id: SessionId.of('G1', w('2026-W48')),
          attendances: [Attendance.of(PlayerId.of('P1'), NOW)],
        }),
      );
      useCase = createUseCase(
        sessionRepository,
        InMemoryPlayerRepository.with(seasonMember()),
        InMemorySeasonRepository.with(
          seasonWith({
            memberIds: [PlayerId.of('P1')],
            pausedWeeks: [w('2026-W48')],
          }),
        ),
      );

      const result = await useCase.execute(input('self'));

      expect(result.status).toBe('paused');
      expect(await rosterIdsOf(sessionRepository)).toEqual(['P1']);
    });

    it('does not auto-register season members before the first week', async () => {
      const sessionRepository = InMemorySessionRepository.empty();
      useCase = createUseCase(
        sessionRepository,
        InMemoryPlayerRepository.with(seasonMember()),
        InMemorySeasonRepository.with(
          seasonWith({
            firstWeek: w('2026-W49'),
            memberIds: [PlayerId.of('P1')],
          }),
        ),
      );

      const result = await useCase.execute(input('self'));

      expect(result).toEqual({
        status: 'not-registered',
        playerName: 'Member',
        playDate: '2026-11-25',
        roster: [],
        absentees: [],
      });
      expect(await rosterIdsOf(sessionRepository)).toEqual([]);
    });
  });
});

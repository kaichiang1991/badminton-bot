import { FindPlayerByLineUserUseCase } from '../../attendance/application/find-player-by-line-user/find-player-by-line-user.use-case.js';
import { PlayerIdGenerator } from '../../attendance/application/ports/player-id-generator.js';
import { RegisterAttendanceUseCase } from '../../attendance/application/register-attendance/register-attendance.use-case.js';
import { PlayerId } from '../../attendance/domain/player-id.js';
import { InMemoryPlayerRepository } from '../../attendance/infrastructure/in-memory-player.repository.js';
import { InMemorySessionRepository } from '../../attendance/infrastructure/in-memory-session.repository.js';
import { RosterAssembler } from '../../attendance/application/roster-assembler.js';
import { CurrentSessionResolver } from '../../attendance/application/current-session-resolver.js';
import { InMemorySeasonRepository } from '../../attendance/infrastructure/in-memory-season.repository.js';
import { AttendanceRegistrarAdapter } from './attendance-registrar.adapter.js';
import { CancelAttendanceUseCase } from '../../attendance/application/cancel-attendance/cancel-attendance.use-case.js';
import { SeasonRepository } from '../../attendance/domain/ports/season.repository.js';
import { Season } from '../../attendance/domain/season.js';
import { SeasonId } from '../../attendance/domain/season-id.js';
import { WeekOf } from '../../attendance/domain/week-of.js';

const NOW = new Date('2026-11-25T04:00:00Z'); // 台北週三 12:00

class FixedPlayerIdGenerator extends PlayerIdGenerator {
  private seq = 0;
  next() {
    return PlayerId.of(`P${++this.seq}`);
  }
}

/**
 * 用真的 attendance use case + in-memory repository，
 * 驗證 adapter 把 line 的參數正確轉成 attendance 的 input，結果也正確帶回來。
 */
describe('AttendanceRegistrarAdapter', () => {
  let adapter: AttendanceRegistrarAdapter;

  const createAdapter = (
    seasons: SeasonRepository = InMemorySeasonRepository.empty(),
  ) => {
    // register 和 cancel 要共用同一份 repository，取消才看得到報名開的場次
    const players = InMemoryPlayerRepository.empty();
    const sessions = InMemorySessionRepository.empty();
    const resolver = new CurrentSessionResolver(sessions, seasons);
    const rosterAssembler = new RosterAssembler(players);
    return new AttendanceRegistrarAdapter(
      new FindPlayerByLineUserUseCase(players),
      new RegisterAttendanceUseCase(
        sessions,
        players,
        new FixedPlayerIdGenerator(),
        resolver,
        rosterAssembler,
      ),
      new CancelAttendanceUseCase(sessions, players, resolver, rosterAssembler),
    );
  };

  /** NOW 那一週（2026-W48）暫停的季 */
  const pausedSeasons = () =>
    InMemorySeasonRepository.with(
      Season.restore({
        id: SeasonId.of('S1'),
        groupId: 'C123',
        firstWeek: WeekOf.parse('2026-W48'),
        count: 3,
        memberIds: [],
        pausedWeeks: [WeekOf.parse('2026-W48')],
      }),
    );

  const PAUSED = { status: 'paused', playDate: '2026-11-25', roster: [] };

  beforeEach(() => {
    adapter = createAdapter();
  });

  const self = (lineUserId: string, displayName: string) =>
    adapter.registerSelf({
      groupId: 'C123',
      lineUserId,
      displayName,
      now: NOW,
    });

  describe('findPlayerName', () => {
    it('returns null when the member does not exist', async () => {
      await expect(adapter.findPlayerName('C123', 'U1')).resolves.toBeNull();
    });

    it('returns the stored name once the member has registered', async () => {
      await self('U1', '小明');

      await expect(adapter.findPlayerName('C123', 'U1')).resolves.toBe('小明');
    });

    it('does not find a member of another group', async () => {
      await self('U1', '小明');

      await expect(adapter.findPlayerName('C999', 'U1')).resolves.toBeNull();
    });
  });

  describe('registerSelf', () => {
    it('registers the member and returns the outcome', async () => {
      await expect(self('U1', '小明')).resolves.toEqual({
        status: 'registered',
        playerName: '小明',
        position: 1,
        playDate: '2026-11-25',
        roster: [{ name: '小明', walkIn: false }],
        absentees: [],
      });
    });

    it('reports already-registered on the second +1', async () => {
      await self('U1', '小明');

      await expect(self('U1', '小明')).resolves.toEqual({
        status: 'already-registered',
        playerName: '小明',
        position: 1,
        playDate: '2026-11-25',
        roster: [{ name: '小明', walkIn: false }],
        absentees: [],
      });
    });

    it('passes through paused', async () => {
      adapter = createAdapter(pausedSeasons());

      await expect(self('U1', '小明')).resolves.toEqual(PAUSED);
    });
  });

  describe('registerProxy', () => {
    it('registers the guest after existing attendees', async () => {
      await self('U1', '小明');

      await expect(
        adapter.registerProxy({ groupId: 'C123', name: '阿華', now: NOW }),
      ).resolves.toEqual({
        status: 'registered',
        playerName: '阿華',
        position: 2,
        playDate: '2026-11-25',
        roster: [
          { name: '小明', walkIn: false },
          { name: '阿華', walkIn: false },
        ],
        absentees: [],
      });
    });

    it('does not treat the guest as a member', async () => {
      await adapter.registerProxy({
        groupId: 'C123',
        name: '阿華',
        now: NOW,
      });

      await expect(adapter.findPlayerName('C123', '阿華')).resolves.toBeNull();
    });

    it('passes through paused', async () => {
      adapter = createAdapter(pausedSeasons());

      await expect(
        adapter.registerProxy({ groupId: 'C123', name: '阿華', now: NOW }),
      ).resolves.toEqual(PAUSED);
    });
  });

  describe('cancelSelf', () => {
    const cancelSelf = (lineUserId: string) =>
      adapter.cancelSelf({ groupId: 'C123', lineUserId, now: NOW });

    it('cancels a registered member and returns the remaining roster', async () => {
      await self('U1', '小明');
      await self('U2', '阿華');

      await expect(cancelSelf('U1')).resolves.toEqual({
        status: 'canceled',
        playerName: '小明',
        playDate: '2026-11-25',
        roster: [{ name: '阿華', walkIn: false }],
        absentees: [],
      });
    });

    it('reports not-registered with a null name for an unknown member', async () => {
      await expect(cancelSelf('U1')).resolves.toEqual({
        status: 'not-registered',
        playerName: null,
        playDate: '2026-11-25',
        roster: [],
        absentees: [],
      });
    });

    it('passes through paused', async () => {
      adapter = createAdapter(pausedSeasons());

      await expect(cancelSelf('U1')).resolves.toEqual(PAUSED);
    });
  });

  describe('cancelProxy', () => {
    const cancelProxy = (name: string) =>
      adapter.cancelProxy({ groupId: 'C123', name, now: NOW });

    it('cancels a registered guest', async () => {
      await adapter.registerProxy({
        groupId: 'C123',
        name: '阿華',
        now: NOW,
      });

      await expect(cancelProxy('阿華')).resolves.toEqual({
        status: 'canceled',
        playerName: '阿華',
        playDate: '2026-11-25',
        roster: [],
        absentees: [],
      });
    });

    it('reports not-registered with the given name for an unknown guest', async () => {
      await self('U1', '小明');

      await expect(cancelProxy('阿華')).resolves.toEqual({
        status: 'not-registered',
        playerName: '阿華',
        playDate: '2026-11-25',
        roster: [{ name: '小明', walkIn: false }],
        absentees: [],
      });
    });

    it('passes through paused', async () => {
      adapter = createAdapter(pausedSeasons());

      await expect(cancelProxy('阿華')).resolves.toEqual(PAUSED);
    });
  });
});

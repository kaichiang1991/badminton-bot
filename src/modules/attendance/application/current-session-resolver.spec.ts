import {
  CurrentSession,
  CurrentSessionResolver,
} from './current-session-resolver.js';
import { InMemorySessionRepository } from '../infrastructure/in-memory-session.repository.js';
import { InMemorySeasonRepository } from '../infrastructure/in-memory-season.repository.js';
import { Season } from '../domain/season.js';
import { SeasonId } from '../domain/season-id.js';
import { WeekOf } from '../domain/week-of.js';
import { Session } from '../domain/session.js';
import { SessionId } from '../domain/session-id.js';
import { PlayerId } from '../domain/player-id.js';
import { Attendance } from '../domain/attendance.js';
import { SessionOpened } from '../domain/session-events.js';

// 台北時間 2026-11-25（週三，打球日）中午 → 目前場次是 2026-W48
const NOW = new Date('2026-11-25T04:00:00Z');
const CURRENT_WEEK = '2026-W48';

function w(week: string) {
  return WeekOf.parse(week);
}

const P1 = PlayerId.of('P1');
const P2 = PlayerId.of('P2');
const WALK_IN = PlayerId.of('P9');

const currentSessionId = (groupId = 'G1') =>
  SessionId.of(groupId, w(CURRENT_WEEK));

/** 每次建立新的物件，測試之間不共用聚合。 */
const seasonOf = (
  overrides: Partial<Parameters<typeof Season.restore>[0]> = {},
) =>
  Season.restore({
    id: SeasonId.of('S1'),
    groupId: 'G1',
    firstWeek: w(CURRENT_WEEK),
    count: 3,
    memberIds: [P1, P2],
    pausedWeeks: [],
    ...overrides,
  });

/** 已經存在、上面有一個臨打的場次。 */
const existingSession = () =>
  Session.restore({
    id: currentSessionId(),
    attendances: [Attendance.of(WALK_IN, new Date('2026-11-23T04:00:00Z'))],
  });

const rosterIds = (session: Session) => session.roster.map((a) => a.id.value);

function expectOpen(
  result: CurrentSession,
): asserts result is Extract<CurrentSession, { kind: 'open' }> {
  expect(result.kind).toBe('open');
}

describe('CurrentSessionResolver', () => {
  describe('沒有季', () => {
    it('沒有場次：開空場，isNew 是 true', async () => {
      const resolver = new CurrentSessionResolver(
        InMemorySessionRepository.empty(),
        InMemorySeasonRepository.empty(),
      );

      const result = await resolver.resolve('G1', NOW);

      expectOpen(result);
      expect(result.isNew).toBe(true);
      expect(result.week.equals(w(CURRENT_WEEK))).toBe(true);
      expect(result.session.id.equals(currentSessionId())).toBe(true);
      expect(rosterIds(result.session)).toEqual([]);
    });

    it('沒有場次：開場後存檔，repository 找得到', async () => {
      const sessionRepository = InMemorySessionRepository.empty();
      const resolver = new CurrentSessionResolver(
        sessionRepository,
        InMemorySeasonRepository.empty(),
      );

      await resolver.resolve('G1', NOW);

      expect(await sessionRepository.findById(currentSessionId())).not.toBe(
        null,
      );
    });

    it('已有場次：回同一場，isNew 是 false', async () => {
      const resolver = new CurrentSessionResolver(
        InMemorySessionRepository.with(existingSession()),
        InMemorySeasonRepository.empty(),
      );

      const result = await resolver.resolve('G1', NOW);

      expectOpen(result);
      expect(result.isNew).toBe(false);
      expect(rosterIds(result.session)).toEqual(['P9']);
    });

    it('連續兩次：第二次是同一場，isNew 是 false', async () => {
      const resolver = new CurrentSessionResolver(
        InMemorySessionRepository.empty(),
        InMemorySeasonRepository.empty(),
      );

      const first = await resolver.resolve('G1', NOW);
      const second = await resolver.resolve('G1', NOW);

      expectOpen(first);
      expectOpen(second);
      expect(first.isNew).toBe(true);
      expect(second.isNew).toBe(false);
    });

    it('已有場次身上還有沒發布的 SessionOpened：isNew 仍是 false', async () => {
      // use case 開場存檔後沒人取走事件時，in-memory repository 裡的 session 就是這個狀態
      const opened = Session.open(currentSessionId(), NOW);
      const resolver = new CurrentSessionResolver(
        InMemorySessionRepository.with(opened),
        InMemorySeasonRepository.empty(),
      );

      const result = await resolver.resolve('G1', NOW);

      expectOpen(result);
      expect(result.isNew).toBe(false);
    });

    it('不取走 session 的領域事件', async () => {
      const resolver = new CurrentSessionResolver(
        InMemorySessionRepository.empty(),
        InMemorySeasonRepository.empty(),
      );

      const result = await resolver.resolve('G1', NOW);

      expectOpen(result);
      expect(result.session.pullEvents().at(0)).toBeInstanceOf(SessionOpened);
    });
  });

  describe('季的打球週', () => {
    it('沒有場次：開場並依加入順序報名季租成員', async () => {
      const resolver = new CurrentSessionResolver(
        InMemorySessionRepository.empty(),
        InMemorySeasonRepository.with(seasonOf({ memberIds: [P2, P1] })),
      );

      const result = await resolver.resolve('G1', NOW);

      expectOpen(result);
      expect(result.isNew).toBe(true);
      expect(rosterIds(result.session)).toEqual(['P2', 'P1']);
    });

    it('沒有場次：存進 repository 的場次帶著季租成員', async () => {
      const sessionRepository = InMemorySessionRepository.empty();
      const resolver = new CurrentSessionResolver(
        sessionRepository,
        InMemorySeasonRepository.with(seasonOf()),
      );

      await resolver.resolve('G1', NOW);

      const saved = await sessionRepository.findById(currentSessionId());
      expect(saved && rosterIds(saved)).toEqual(['P1', 'P2']);
    });

    it('已有場次：不再補報名季租成員', async () => {
      const resolver = new CurrentSessionResolver(
        InMemorySessionRepository.with(existingSession()),
        InMemorySeasonRepository.with(seasonOf()),
      );

      const result = await resolver.resolve('G1', NOW);

      expectOpen(result);
      expect(result.isNew).toBe(false);
      expect(rosterIds(result.session)).toEqual(['P9']);
    });
  });

  describe('不自動報名的情況', () => {
    it('季還沒開始：開空場', async () => {
      const resolver = new CurrentSessionResolver(
        InMemorySessionRepository.empty(),
        InMemorySeasonRepository.with(seasonOf({ firstWeek: w('2026-W49') })),
      );

      const result = await resolver.resolve('G1', NOW);

      expectOpen(result);
      expect(result.isNew).toBe(true);
      expect(rosterIds(result.session)).toEqual([]);
    });

    it('季已經打完：開空場', async () => {
      const resolver = new CurrentSessionResolver(
        InMemorySessionRepository.empty(),
        InMemorySeasonRepository.with(
          seasonOf({ firstWeek: w('2026-W45'), count: 3 }),
        ),
      );

      const result = await resolver.resolve('G1', NOW);

      expectOpen(result);
      expect(rosterIds(result.session)).toEqual([]);
    });

    it('只有別的群組有季：開空場', async () => {
      const resolver = new CurrentSessionResolver(
        InMemorySessionRepository.empty(),
        InMemorySeasonRepository.with(seasonOf({ groupId: 'G2' })),
      );

      const result = await resolver.resolve('G1', NOW);

      expectOpen(result);
      expect(rosterIds(result.session)).toEqual([]);
    });
  });

  describe('暫停週', () => {
    const pausedSeason = () => seasonOf({ pausedWeeks: [w(CURRENT_WEEK)] });

    it('回 paused 並帶 week', async () => {
      const resolver = new CurrentSessionResolver(
        InMemorySessionRepository.empty(),
        InMemorySeasonRepository.with(pausedSeason()),
      );

      const result = await resolver.resolve('G1', NOW);

      expect(result.kind).toBe('paused');
      expect(result.week.equals(w(CURRENT_WEEK))).toBe(true);
    });

    it('不開場：repository 找不到那一場', async () => {
      const sessionRepository = InMemorySessionRepository.empty();
      const resolver = new CurrentSessionResolver(
        sessionRepository,
        InMemorySeasonRepository.with(pausedSeason()),
      );

      await resolver.resolve('G1', NOW);

      expect(await sessionRepository.findById(currentSessionId())).toBe(null);
    });

    it('已有場次也回 paused，原本的報名資料保留', async () => {
      const sessionRepository =
        InMemorySessionRepository.with(existingSession());
      const resolver = new CurrentSessionResolver(
        sessionRepository,
        InMemorySeasonRepository.with(pausedSeason()),
      );

      const result = await resolver.resolve('G1', NOW);

      expect(result.kind).toBe('paused');
      const kept = await sessionRepository.findById(currentSessionId());
      expect(kept && rosterIds(kept)).toEqual(['P9']);
    });

    it('暫停的是別週：照常開場並報名季租成員', async () => {
      const resolver = new CurrentSessionResolver(
        InMemorySessionRepository.empty(),
        InMemorySeasonRepository.with(
          seasonOf({ pausedWeeks: [w('2026-W49')] }),
        ),
      );

      const result = await resolver.resolve('G1', NOW);

      expectOpen(result);
      expect(rosterIds(result.session)).toEqual(['P1', 'P2']);
    });
  });
});

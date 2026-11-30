import { SeasonId } from './season-id.js';
import { WeekOf } from './week-of.js';
import { PlayerId } from './player-id.js';
import { Season } from './season.js';
import {
  SeasonMemberAdded,
  SeasonOpened,
  SeasonWeekPaused,
  SeasonWeekResumed,
} from './season-events.js';
import {
  AlreadySeasonMemberError,
  CannotPauseError,
  CannotResumeError,
  type CannotPauseReason,
  type CannotResumeReason,
} from './season-errors.js';

const NOW = new Date('2026-11-25T04:00:00Z');
const w = (value: string) => WeekOf.parse(value);
const p = (value: string) => PlayerId.of(value);

/** 每個測試自己建一季，避免共用的 season 被前一個測試改到。 */
const seasonWith = (
  params: {
    firstWeek?: string;
    count?: number;
    paused?: string[];
  } = {},
) =>
  Season.restore({
    id: SeasonId.of('S1'),
    groupId: 'G1',
    firstWeek: w(params.firstWeek ?? '2026-W48'),
    count: params.count ?? 3,
    memberIds: [],
    pausedWeeks: (params.paused ?? []).map((value) => w(value)),
  });

/** 執行 fn 並回傳它丟出的錯誤；沒丟錯就讓測試失敗。只呼叫一次，才能接著檢查狀態沒變。 */
const thrownBy = (fn: () => void): unknown => {
  try {
    fn();
  } catch (error) {
    return error;
  }
  throw new Error('expected to throw');
};

const openSeason = (params: { groupId?: string; count?: number } = {}) =>
  Season.open({
    id: SeasonId.of('S1'),
    groupId: params.groupId ?? 'G1',
    firstWeek: w('2026-W48'),
    count: params.count ?? 12,
    now: NOW,
  });

describe('Season', () => {
  describe('open', () => {
    it('opens with no members and no paused weeks', () => {
      const season = openSeason();

      expect(season).toBeInstanceOf(Season);
      expect(season.id.value).toBe('S1');
      expect(season.groupId).toBe('G1');
      expect(season.firstWeek.toString()).toBe('2026-W48');
      expect(season.count).toBe(12);
      expect(season.memberIds).toEqual([]);
      expect(season.pausedWeeks).toEqual([]);
    });

    it('records SeasonOpened', () => {
      const events = openSeason().pullEvents();

      expect(events).toHaveLength(1);
      expect(events[0]).toBeInstanceOf(SeasonOpened);
      expect(events[0]).toMatchObject({
        seasonId: 'S1',
        groupId: 'G1',
        firstWeek: '2026-W48',
        count: 12,
        occurredAt: NOW,
      });
    });

    it.each(['', '   '])('rejects blank groupId %j', (groupId) => {
      expect(() => openSeason({ groupId })).toThrow('groupId cannot be empty');
    });

    it.each([0, -1, 1.5])('rejects count %j', (count) => {
      expect(() => openSeason({ count })).toThrow(
        'count must be a positive integer',
      );
    });

    it('accepts count 1', () => {
      expect(openSeason({ count: 1 }).count).toBe(1);
    });
  });

  it('returns copies from array getters', () => {
    const season = Season.restore({
      id: SeasonId.of('S1'),
      groupId: 'G1',
      firstWeek: w('2026-W48'),
      count: 3,
      memberIds: [p('P1')],
      pausedWeeks: [w('2026-W49')],
    });

    season.memberIds.push(p('P2'));
    season.pausedWeeks.push(w('2026-W50'));
    season.playWeeks.push(w('2027-W01'));

    expect(season.memberIds.map(String)).toEqual(['P1']);
    expect(season.pausedWeeks.map(String)).toEqual(['2026-W49']);
    expect(season.playWeeks.map(String)).toEqual([
      '2026-W48',
      '2026-W50',
      '2026-W51',
    ]);
  });

  it('restore a season', () => {
    const season = Season.restore({
      id: SeasonId.of('S1'),
      groupId: 'G1',
      firstWeek: WeekOf.parse('2026-W48'),
      count: 12,
      memberIds: [p('P1'), p('P2')],
      pausedWeeks: [w('2026-W49'), w('2026-W50')],
    });

    expect(season).toBeInstanceOf(Season);
    expect(season.firstWeek.toString()).toBe('2026-W48');
    expect(season.memberIds.map((p) => p.value)).toEqual(['P1', 'P2']);
    expect(season.pausedWeeks.map((w) => w.toString())).toEqual([
      '2026-W49',
      '2026-W50',
    ]);

    expect(season.pullEvents()).toEqual([]);
  });

  it('copies the arrays passed to restore', () => {
    const memberIds = [p('P1')];
    const season = Season.restore({
      id: SeasonId.of('S1'),
      groupId: 'G1',
      firstWeek: WeekOf.parse('2026-W48'),
      count: 12,
      memberIds,
      pausedWeeks: [],
    });
    memberIds.push(p('P2'));
    expect(season.memberIds.map(String)).toEqual(['P1']);
  });

  it('get if the week is paused', () => {
    const season = Season.restore({
      id: SeasonId.of('S1'),
      groupId: 'G1',
      firstWeek: WeekOf.parse('2026-W48'),
      count: 12,
      memberIds: [p('P1')],
      pausedWeeks: [w('2026-W49')],
    });

    expect(season.isPaused(WeekOf.parse('2026-W48'))).toBe(false);
    expect(season.isPaused(WeekOf.parse('2026-W49'))).toBe(true);
  });

  describe('pausedWeeks', () => {
    it('sorts the weeks restored out of order', () => {
      const season = seasonWith({
        count: 12,
        paused: ['2026-W50', '2026-W48', '2026-W49'],
      });

      expect(season.pausedWeeks.map(String)).toEqual([
        '2026-W48',
        '2026-W49',
        '2026-W50',
      ]);
    });

    it('sorts by date, not by the order they were paused', () => {
      const season = seasonWith({ count: 12 });

      season.pause(w('2026-W52'), w('2026-W48'), NOW);
      season.pause(w('2026-W49'), w('2026-W48'), NOW);

      expect(season.pausedWeeks.map(String)).toEqual(['2026-W49', '2026-W52']);
    });

    it('sorts across a year boundary', () => {
      const season = seasonWith({
        count: 12,
        paused: ['2027-W01', '2026-W52'],
      });

      expect(season.pausedWeeks.map(String)).toEqual(['2026-W52', '2027-W01']);
    });
  });

  describe('playWeeks', () => {
    it('collects count consecutive weeks from firstWeek', () => {
      const season = Season.restore({
        id: SeasonId.of('S1'),
        groupId: 'G1',
        firstWeek: w('2026-W48'),
        count: 3,
        memberIds: [],
        pausedWeeks: [],
      });

      expect(season.playWeeks.map(String)).toEqual([
        '2026-W48',
        '2026-W49',
        '2026-W50',
      ]);
    });

    it('skips paused weeks and still collects count weeks', () => {
      const season = Season.restore({
        id: SeasonId.of('S1'),
        groupId: 'G1',
        firstWeek: w('2026-W48'),
        count: 3,
        memberIds: [],
        pausedWeeks: [w('2026-W49')],
      });

      expect(season.playWeeks.map(String)).toEqual([
        '2026-W48',
        '2026-W50',
        '2026-W51',
      ]);
    });
  });

  describe('playedCount', () => {
    const season = Season.restore({
      id: SeasonId.of('S1'),
      groupId: 'G1',
      firstWeek: w('2026-W48'),
      count: 12,
      memberIds: [p('P1')],
      pausedWeeks: [w('2026-W49')],
    });

    it('is 0 before the season starts', () => {
      expect(season.playedCount(w('2026-W47'))).toBe(0);
    });

    it('is 0 in the first week (not played yet)', () => {
      expect(season.playedCount(w('2026-W48'))).toBe(0);
    });

    it('counts the first week once the current week moves on', () => {
      // 週三打完、週四起目前場次是下週：呼叫端會傳 sessionWeekFor(週四) = W49
      expect(season.playedCount(w('2026-W49'))).toBe(1);
    });

    it('does not count paused weeks', () => {
      // W48 打過、W49 暫停
      expect(season.playedCount(w('2026-W50'))).toBe(1);
      expect(season.playedCount(w('2026-W51'))).toBe(2);
    });

    it('is capped at count after the season ends', () => {
      expect(season.playedCount(w('2027-W30'))).toBe(12);
    });

    it('does not count a paused first week', () => {
      const pausedFirst = Season.restore({
        id: SeasonId.of('S1'),
        groupId: 'G1',
        firstWeek: w('2026-W48'),
        count: 12,
        memberIds: [p('P1')],
        pausedWeeks: [w('2026-W48')],
      });

      expect(pausedFirst.playedCount(w('2026-W49'))).toBe(0);
    });
  });

  describe('remainCount', () => {
    // 2026-W48 起 12 次，W49 暫停
    const season = seasonWith({ count: 12, paused: ['2026-W49'] });

    it('is count before the season starts', () => {
      expect(season.remainCount(w('2026-W47'))).toBe(12);
    });

    it('is count in the first week (not played yet)', () => {
      expect(season.remainCount(w('2026-W48'))).toBe(12);
    });

    it('goes down once the current week moves past a play week', () => {
      expect(season.remainCount(w('2026-W49'))).toBe(11);
    });

    it('does not go down for a paused week', () => {
      // W48 打過、W49 暫停、W50 打過
      expect(season.remainCount(w('2026-W50'))).toBe(11);
      expect(season.remainCount(w('2026-W51'))).toBe(10);
    });

    it('is 1 in the week of the last play day', () => {
      const short = seasonWith({ count: 3 }); // W48 ～ W50

      expect(short.remainCount(w('2026-W50'))).toBe(1);
    });

    it('is 0 after the season ends', () => {
      expect(season.remainCount(w('2027-W30'))).toBe(0);
    });
  });

  describe('lastWeek', () => {
    it('is firstWeek when count is 1', () => {
      expect(seasonWith({ count: 1 }).lastWeek.toString()).toBe('2026-W48');
    });

    it('is count - 1 weeks after firstWeek without pauses', () => {
      expect(seasonWith({ count: 3 }).lastWeek.toString()).toBe('2026-W50');
    });

    it('is pushed back by a paused week', () => {
      expect(
        seasonWith({ count: 3, paused: ['2026-W49'] }).lastWeek.toString(),
      ).toBe('2026-W51');
    });

    it('is not a paused week when the original last week is paused', () => {
      expect(
        seasonWith({ count: 3, paused: ['2026-W50'] }).lastWeek.toString(),
      ).toBe('2026-W51');
    });

    it('crosses a year boundary', () => {
      // 2026 年有 53 週
      expect(
        seasonWith({ firstWeek: '2026-W52', count: 3 }).lastWeek.toString(),
      ).toBe('2027-W01');
    });
  });

  describe('isPlayWeek', () => {
    it('is true for weeks in the season', () => {
      const season = seasonWith({ count: 3 });
      expect(season.isPlayWeek(w('2026-W48'))).toBe(true);
      expect(season.isPlayWeek(w('2026-W50'))).toBe(true);
    });

    it('is false before the first week', () => {
      expect(seasonWith({ count: 3 }).isPlayWeek(w('2026-W47'))).toBe(false);
    });

    it('is false after the last week', () => {
      expect(seasonWith({ count: 3 }).isPlayWeek(w('2026-W51'))).toBe(false);
    });

    it('is false right after the only week when count is 1', () => {
      expect(seasonWith({ count: 1 }).isPlayWeek(w('2026-W49'))).toBe(false);
    });

    it('is false for a paused week', () => {
      expect(
        seasonWith({ count: 3, paused: ['2026-W48'] }).isPlayWeek(
          w('2026-W48'),
        ),
      ).toBe(false);
    });

    it('is true for the week pushed in by a pause', () => {
      expect(
        seasonWith({ count: 3, paused: ['2026-W48'] }).isPlayWeek(
          w('2026-W51'),
        ),
      ).toBe(true);
    });
  });

  describe('addMember', () => {
    let season: Season;
    beforeEach(() => {
      season = openSeason();
      season.pullEvents();
    });

    it('adds a member to the season', () => {
      season.addMember(p('P1'), NOW);

      expect(season.memberIds.map(String)).toEqual(['P1']);
    });

    it('keeps members in the order they were added', () => {
      season.addMember(p('P2'), NOW);
      season.addMember(p('P1'), NOW);

      expect(season.memberIds.map(String)).toEqual(['P2', 'P1']);
    });

    it('records SeasonMemberAdded', () => {
      season.addMember(p('P1'), NOW);

      const events = season.pullEvents();
      expect(events).toHaveLength(1);
      expect(events[0]).toBeInstanceOf(SeasonMemberAdded);
      expect(events[0]).toMatchObject({
        seasonId: 'S1',
        playerId: 'P1',
        occurredAt: NOW,
      });
    });

    it('rejects the same member twice without changing anything', () => {
      season.addMember(p('P1'), NOW);
      season.pullEvents();

      const error = thrownBy(() => season.addMember(p('P1'), NOW));

      expect(error).toBeInstanceOf(AlreadySeasonMemberError);
      expect(error).toMatchObject({ playerId: 'P1' });
      expect(season.memberIds.map(String)).toEqual(['P1']);
      expect(season.pullEvents()).toEqual([]);
    });
  });

  describe('pause', () => {
    // W48 已暫停 → 打球週是 W49、W50、W51
    let season: Season;

    beforeEach(() => {
      season = seasonWith({ count: 3, paused: ['2026-W48'] });
    });

    const expectCannotPause = (
      week: string,
      currentWeek: string,
      reason: CannotPauseReason,
    ): void => {
      const error = thrownBy(() => season.pause(w(week), w(currentWeek), NOW));

      expect(error).toBeInstanceOf(CannotPauseError);
      expect(error).toMatchObject({ week, reason });
      // 先檢查、再修改：丟錯時狀態不變、不記錄事件
      expect(season.pausedWeeks.map(String)).toEqual(['2026-W48']);
      expect(season.pullEvents()).toEqual([]);
    };

    it('pauses an upcoming week, pushes lastWeek back and records the event', () => {
      season.pause(w('2026-W50'), w('2026-W49'), NOW);

      expect(season.isPaused(w('2026-W50'))).toBe(true);
      expect(season.lastWeek.toString()).toBe('2026-W52');

      const events = season.pullEvents();
      expect(events).toHaveLength(1);
      expect(events[0]).toBeInstanceOf(SeasonWeekPaused);
      expect(events[0]).toMatchObject({
        seasonId: 'S1',
        week: '2026-W50',
        occurredAt: NOW,
      });
    });

    it('pauses the current week (not played yet)', () => {
      season.pause(w('2026-W49'), w('2026-W49'), NOW);

      expect(season.isPaused(w('2026-W49'))).toBe(true);
    });

    it('pauses the week pushed in by an earlier pause', () => {
      // W51 是因為 W48 暫停才變成打球週
      season.pause(w('2026-W51'), w('2026-W49'), NOW);

      expect(season.lastWeek.toString()).toBe('2026-W52');
    });

    it('rejects an already paused week', () => {
      expectCannotPause('2026-W48', '2026-W48', 'already-paused');
    });

    it('rejects a week before the season', () => {
      expectCannotPause('2026-W47', '2026-W47', 'not-a-play-week');
    });

    it('rejects a week after the season', () => {
      expectCannotPause('2026-W52', '2026-W49', 'not-a-play-week');
    });

    it('rejects a week that has been played', () => {
      expectCannotPause('2026-W49', '2026-W50', 'already-played');
    });
  });

  describe('resume', () => {
    let season: Season;

    const expectCannotResume = (
      week: string,
      currentWeek: string,
      reason: CannotResumeReason,
    ): void => {
      const error = thrownBy(() => season.resume(w(week), w(currentWeek), NOW));

      expect(error).toBeInstanceOf(CannotResumeError);
      expect(error).toMatchObject({ week, reason });
      // 先檢查、再修改：丟錯時狀態不變、不記錄事件
      expect(season.pausedWeeks.map(String)).toEqual(['2026-W48']);
      expect(season.pullEvents()).toEqual([]);
    };

    beforeEach(() => {
      season = seasonWith({ count: 3, paused: ['2026-W48'] });
    });

    it('rejects a week that has not been paused', () => {
      expectCannotResume('2026-W49', '2026-W49', 'not-paused');
    });

    it('rejects a week that has been played', () => {
      expectCannotResume('2026-W48', '2026-W49', 'already-played');
    });

    it('resumes a paused week, pulls lastWeek forward and records the event', () => {
      const weekToResume = w('2026-W48');
      season.resume(weekToResume, w('2026-W48'), NOW);

      expect(season.isPlayWeek(weekToResume)).toBe(true);
      expect(season.lastWeek.toString()).toBe('2026-W50');

      const events = season.pullEvents();
      expect(events).toHaveLength(1);
      expect(events[0]).toBeInstanceOf(SeasonWeekResumed);
      expect(events[0]).toMatchObject({
        seasonId: 'S1',
        week: '2026-W48',
        occurredAt: NOW,
      });
    });

    it('resumes an upcoming paused week', () => {
      // W48、W50 暫停 → 打球週 W49、W51、W52
      const twoPaused = seasonWith({
        count: 3,
        paused: ['2026-W48', '2026-W50'],
      });

      twoPaused.resume(w('2026-W50'), w('2026-W49'), NOW);

      expect(twoPaused.pausedWeeks.map(String)).toEqual(['2026-W48']);
      expect(twoPaused.lastWeek.toString()).toBe('2026-W51');
    });
  });
});

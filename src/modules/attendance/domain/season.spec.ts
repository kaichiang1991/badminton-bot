import { SeasonId } from './season-id.js';
import { WeekOf } from './week-of.js';
import { PlayerId } from './player-id.js';
import { Season } from './season.js';
import {
  SeasonMemberAdded,
  SeasonOpened,
  SeasonWeekPaused,
} from './season-events.js';
import { AlreadySeasonMemberError, CannotPauseError } from './season-errors.js';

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

  describe('AddMember', () => {
    let season: Season;
    beforeEach(() => {
      season = openSeason();
      season.pullEvents();
    });

    it('add a member to the season', () => {
      season.addMember(p('P1'), NOW);

      expect(season.memberIds).toHaveLength(1);
      expect(season.memberIds.map((id) => id.toString())).toEqual(['P1']);
    });

    it('add a member with event', () => {
      season.addMember(p('P1'), NOW);

      const events = season.pullEvents();
      expect(events).toHaveLength(1);
      expect(events[0]).toBeInstanceOf(SeasonMemberAdded);
    });

    it('add the same member twice', () => {
      season.addMember(p('P1'), NOW);
      season.pullEvents();

      expect(() => season.addMember(p('P1'), NOW)).toThrow(
        AlreadySeasonMemberError,
      );
    });
  });

  describe('pause', () => {
    let season: Season;

    beforeEach(() => {
      season = seasonWith({ count: 3, paused: ['2026-W48'] });
    });

    it('throws already pause error', () => {
      expect(() => season.pause(w('2026-W48'), w('2026-W48'), NOW)).toThrow(
        CannotPauseError,
      );
      expect(() => season.pause(w('2026-W48'), w('2026-W48'), NOW)).toThrow(
        expect.objectContaining({
          reason: 'already-paused',
        }),
      );
    });

    it('throws not-play-week error', () => {
      expect(() => season.pause(w('2026-W47'), w('2026-W47'), NOW)).toThrow(
        CannotPauseError,
      );
      expect(() => season.pause(w('2026-W47'), w('2026-W47'), NOW)).toThrow(
        expect.objectContaining({
          reason: 'not-a-play-week',
        }),
      );
    });

    it('throws when the play is over', () => {
      expect(() => season.pause(w('2026-W49'), w('2026-W50'), NOW)).toThrow(
        CannotPauseError,
      );
      expect(() => season.pause(w('2026-W49'), w('2026-W50'), NOW)).toThrow(
        expect.objectContaining({
          reason: 'already-played',
        }),
      );
    });

    it('pauses a upcoming week and records event', () => {
      const week = w('2026-W49');
      season.pause(week, w('2026-W49'), NOW);

      expect(season.isPaused(week)).toBe(true);

      const events = season.pullEvents();
      expect(events).toHaveLength(1);
      expect(events[0]).toBeInstanceOf(SeasonWeekPaused);
    });
  });
});

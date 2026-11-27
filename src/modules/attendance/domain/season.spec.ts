import { SeasonId } from './season-id.js';
import { WeekOf } from './week-of.js';
import { PlayerId } from './player-id.js';
import { Season } from './season.js';

const NOW = new Date('2026-11-25T04:00:00Z');
const w = (value: string) => WeekOf.parse(value);
const p = (value: string) => PlayerId.of(value);

describe('Season', () => {
  it('opens a season with no date provided', () => {
    const season = Season.open({
      id: SeasonId.of('S1'),
      groupId: 'G1',
      firstWeek: WeekOf.parse('2026-W48'),
      count: 12,
      now: NOW,
    });

    expect(season).toBeInstanceOf(Season);
    expect(season.firstWeek.toString()).toBe('2026-W48');
    expect(season.count).toBe(12);
  });

  it('restore a season', () => {
    const season = Season.restore({
      id: SeasonId.of('S1'),
      groupId: 'G1',
      firstWeek: WeekOf.parse('2026-W48'),
      count: 12,
      memberIds: [p('P1'), p('P2')],
      pauseWeeks: [w('2026-W49'), w('2026-W50')],
    });

    expect(season).toBeInstanceOf(Season);
    expect(season.firstWeek.toString()).toBe('2026-W48');
    expect(season.memberIds.map((p) => p.value)).toEqual(['P1', 'P2']);
    expect(season.pauseWeeks.map((w) => w.toString())).toEqual([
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
      pauseWeeks: [],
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
      pauseWeeks: [w('2026-W49')],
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
        pauseWeeks: [],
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
        pauseWeeks: [w('2026-W49')],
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
      pauseWeeks: [w('2026-W49')],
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
        pauseWeeks: [w('2026-W48')],
      });

      expect(pausedFirst.playedCount(w('2026-W49'))).toBe(0);
    });
  });

  it('pauses one week and isPaused() correct', () => {
    const season = Season.restore({
      id: SeasonId.of('S1'),
      groupId: 'G1',
      firstWeek: w('2026-W48'),
      count: 12,
      memberIds: [p('P1')],
      pauseWeeks: [],
    });

    season.pause(w('2026-W49'));

    expect(season.isPaused(w('2026-W48'))).toBe(false);
    expect(season.isPaused(w('2026-W49'))).toBe(true);
  });

  describe('lastWeek', () => {
    const season = Season.open({
      id: SeasonId.of('S1'),
      groupId: 'G1',
      firstWeek: WeekOf.parse('2026-W48'),
      count: 3,
      now: NOW,
    });

    it('shows last week when season has opened', () => {
      expect(season.lastWeek().toString()).toBe('2026-W50');
    });

    it('delay by pauseWeeks', () => {
      season.pause(w('2026-W49'));

      expect(season.lastWeek().toString()).toBe('2026-W51');
    });
  });

  describe('isPlayWeek', () => {
    const season = Season.open({
      id: SeasonId.of('S1'),
      groupId: 'G1',
      firstWeek: WeekOf.parse('2026-W48'),
      count: 3,
      now: NOW,
    });

    it('is true when the week is in the season', () => {
      expect(season.isPlayWeek(w('2026-W48'))).toBe(true);
      expect(season.isPlayWeek(w('2026-W50'))).toBe(true);
    });

    it('is false before first week', () => {
      expect(season.isPlayWeek(w('2026-W47'))).toBe(false);
    });

    it('is false after the last week', () => {
      expect(season.isPlayWeek(w('2026-W51'))).toBe(false);
    });

    it('is false for a paused week', () => {
      season.pause(w('2026-W48'));

      expect(season.isPlayWeek(w('2026-W48'))).toBe(false);
    });

    it('is true for the week pushed in by a pause', () => {
      season.pause(w('2026-W48'));

      expect(season.isPlayWeek(w('2026-W51'))).toBe(true);
    });
  });
});

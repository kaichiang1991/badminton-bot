import { AggregateRoot } from '../../../shared/domain/index.js';
import { SeasonId } from './season-id.js';
import { WeekOf } from './week-of.js';
import { PlayerId } from './player-id.js';
import { SeasonOpened } from './season-events.js';

class Season extends AggregateRoot<SeasonId> {
  private constructor(
    id: SeasonId,
    readonly groupId: string,
    private _firstWeek: WeekOf,
    readonly count: number,
    private _memberIds: PlayerId[],
    private _pauseWeeks: WeekOf[] = [],
  ) {
    super(id);
  }

  static open(params: {
    id: SeasonId;
    groupId: string;
    firstWeek: WeekOf;
    count: number;
    now: Date;
  }): Season {
    const season = new Season(
      params.id,
      Season.requireNonBlank(params.groupId, 'groupId'),
      params.firstWeek,
      Season.requirePositiveInteger(params.count, 'count'),
      [],
    );
    season.record(
      new SeasonOpened(
        season.id.value,
        season.groupId,
        season.firstWeek.toString(),
        season.count,
        params.now,
      ),
    );
    return season;
  }

  /** 從 repository 還原：不驗證、不記錄事件，陣列複製一份。 */
  static restore(params: {
    id: SeasonId;
    groupId: string;
    firstWeek: WeekOf;
    count: number;
    memberIds: PlayerId[];
    pauseWeeks: WeekOf[];
  }): Season {
    return new Season(
      params.id,
      params.groupId,
      params.firstWeek,
      params.count,
      [...params.memberIds],
      [...params.pauseWeeks],
    );
  }

  private static requireNonBlank(value: string, field: string): string {
    if (value.trim().length === 0) {
      throw new Error(`${field} cannot be empty`);
    }
    return value;
  }

  private static requirePositiveInteger(value: number, field: string): number {
    if (!Number.isInteger(value) || value <= 0) {
      throw new Error(`${field} must be a positive integer`);
    }
    return value;
  }

  get firstWeek(): WeekOf {
    return this._firstWeek;
  }
  get memberIds(): PlayerId[] {
    return [...this._memberIds];
  }
  get pauseWeeks(): WeekOf[] {
    return [...this._pauseWeeks];
  }

  isPaused(week: WeekOf): boolean {
    return this._pauseWeeks.some((w) => w.equals(week));
  }

  get playWeeks(): WeekOf[] {
    const weeks: WeekOf[] = [];
    for (
      let week = this._firstWeek;
      weeks.length < this.count;
      week = week.next()
    ) {
      if (!this.isPaused(week)) weeks.push(week);
    }
    return weeks;
  }

  playedCount(currentWeek: WeekOf): number {
    return this.playWeeks.filter((week) => week.isBefore(currentWeek)).length;
  }
}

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
});

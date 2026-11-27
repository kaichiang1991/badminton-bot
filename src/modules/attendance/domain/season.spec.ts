import { AggregateRoot } from '../../../shared/domain/index.js';
import { SeasonId } from './season-id.js';
import { WeekOf } from './week-of.js';
import { PlayerId } from './player-id.js';

class Season extends AggregateRoot<SeasonId> {
  constructor(
    id: SeasonId,
    readonly groupId: string,
    private _firstWeek: WeekOf,
    readonly count: number,
    private _memberIds: PlayerId[],
    private _pauseWeeks: WeekOf[] = [],
  ) {
    super(id);
  }

  static open(param: {
    id: SeasonId;
    groupId: string;
    firstWeek: string;
    count: number;
    now: Date;
  }): Season {
    return new Season(
      param.id,
      Season.requireNonBlank(param.groupId, 'groupId'),
      WeekOf.parse(Season.requireNonBlank(param.firstWeek, 'firstWeek')),
      param.count,
      [],
    );
  }

  static restore(param: {
    id: SeasonId;
    groupId: string;
    firstWeek: string;
    count: number;
    memberIds: string[];
    pauseWeeks: string[];
  }) {
    return new Season(
      param.id,
      Season.requireNonBlank(param.groupId, 'groupId'),
      WeekOf.parse(Season.requireNonBlank(param.firstWeek, 'firstWeek')),
      param.count,
      param.memberIds.map(PlayerId.of),
      param.pauseWeeks.map(WeekOf.parse),
    );
  }

  private static requireNonBlank(value: string, field: string): string {
    if (value.trim().length === 0) {
      throw new Error(`${field} cannot be empty`);
    }
    return value;
  }

  get firstWeek(): string {
    return this._firstWeek.toString();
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

  playedCount(now: Date) {
    let playedCount = 0;
    for (
      let week = this._firstWeek;
      week.isBefore(WeekOf.containing(now));
      week = week.next()
    ) {
      if (!this._pauseWeeks.some((w) => w.equals(week))) playedCount++;
    }

    return playedCount;
  }
}

const NOW = new Date('2026-11-25T04:00:00Z');
describe('Season', () => {
  it('opens a season with no date provided', () => {
    const season = Season.open({
      id: SeasonId.of('S1'),
      groupId: 'G1',
      firstWeek: '2026-W48',
      count: 12,
      now: NOW,
    });

    expect(season).toBeInstanceOf(Season);
    expect(season.firstWeek).toBe('2026-W48');
    expect(season.count).toBe(12);
  });

  it('restore a season', () => {
    const season = Season.restore({
      id: SeasonId.of('S1'),
      groupId: 'G1',
      firstWeek: '2026-W48',
      count: 12,
      memberIds: ['P1', 'P2'],
      pauseWeeks: ['2026-W49', '2026-W50'],
    });

    expect(season).toBeInstanceOf(Season);
    expect(season.firstWeek).toBe('2026-W48');
    expect(season.memberIds.map((p) => p.value)).toEqual(['P1', 'P2']);
    expect(season.pauseWeeks.map((w) => w.toString())).toEqual([
      '2026-W49',
      '2026-W50',
    ]);
  });

  it('get if the week is paused', () => {
    const season = Season.restore({
      id: SeasonId.of('S1'),
      groupId: 'G1',
      firstWeek: '2026-W48',
      count: 12,
      memberIds: ['P1'],
      pauseWeeks: ['2026-W49'],
    });

    expect(season.isPaused(WeekOf.parse('2026-W48'))).toBe(false);
    expect(season.isPaused(WeekOf.parse('2026-W49'))).toBe(true);
  });

  it('get playedCount by now', () => {
    const season = Season.restore({
      id: SeasonId.of('S1'),
      groupId: 'G1',
      firstWeek: '2026-W48',
      count: 12,
      memberIds: ['P1'],
      pauseWeeks: ['2026-W49'],
    });

    expect(season.playedCount(new Date('2026-11-25T04:00:00Z'))).toBe(0);
    expect(season.playedCount(new Date('2026-11-30T04:00:00Z'))).toBe(1);
  });

  it('get playedCount excluding pause weeks', () => {
    const season = Season.restore({
      id: SeasonId.of('S1'),
      groupId: 'G1',
      firstWeek: '2026-W48',
      count: 12,
      memberIds: ['P1'],
      pauseWeeks: ['2026-W48'],
    });

    expect(season.playedCount(new Date('2026-11-30T04:00:00Z'))).toBe(0);
  });
});

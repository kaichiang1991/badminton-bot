import { AggregateRoot } from '../../../shared/domain/index.js';
import { SeasonId } from './season-id.js';
import { WeekOf } from './week-of.js';
import { PlayerId } from './player-id.js';
import { SeasonOpened } from './season-events.js';

export class Season extends AggregateRoot<SeasonId> {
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

  pause(week: WeekOf) {
    this._pauseWeeks.push(week);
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

  lastWeek(): WeekOf {
    let lastWeek: WeekOf = this._firstWeek;
    let remainCount = this.count;

    do {
      if (!this.isPaused(lastWeek)) {
        remainCount--;
      }

      lastWeek = lastWeek.next();
    } while (remainCount > 1);

    return lastWeek;
  }

  isPlayWeek(week: WeekOf) {
    return (
      week.isBefore(this.lastWeek().next()) &&
      !week.isBefore(this.firstWeek) &&
      !this.isPaused(week)
    );
  }
}

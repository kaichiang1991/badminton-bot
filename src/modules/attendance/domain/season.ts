import { AggregateRoot } from '../../../shared/domain/index.js';
import { SeasonId } from './season-id.js';
import { WeekOf } from './week-of.js';
import { PlayerId } from './player-id.js';
import {
  SeasonMemberAdded,
  SeasonOpened,
  SeasonWeekPaused,
} from './season-events.js';
import { AlreadySeasonMemberError, CannotPauseError } from './season-errors.js';

/**
 * 季：群組租場地的一段期間，從 firstWeek 起涵蓋 count 個非暫停的打球週。
 *
 * 只存來源資料（firstWeek、count、pausedWeeks），打球週、最後一場、已打次數都用推算，
 * 暫停 / 改期時不會有資料不同步的問題。
 * 方法收 currentWeek（WeekOf），不收 now 來算週：時區換算由呼叫端用 PLAY_SCHEDULE 處理。
 */
export class Season extends AggregateRoot<SeasonId> {
  private constructor(
    id: SeasonId,
    readonly groupId: string,
    private _firstWeek: WeekOf,
    readonly count: number,
    private _memberIds: PlayerId[],
    private _pausedWeeks: WeekOf[],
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
    pausedWeeks: WeekOf[];
  }): Season {
    return new Season(
      params.id,
      params.groupId,
      params.firstWeek,
      params.count,
      [...params.memberIds],
      [...params.pausedWeeks],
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
  get pausedWeeks(): WeekOf[] {
    return [...this._pausedWeeks];
  }

  isPaused(week: WeekOf): boolean {
    return this._pausedWeeks.some((w) => w.equals(week));
  }

  /** 季的打球週：從 firstWeek 起跳過暫停週，收滿 count 週。 */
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

  /** 季的最後一場：第 count 個非暫停的打球週，暫停會讓它往後延。 */
  get lastWeek(): WeekOf {
    return this.playWeeks.at(-1)!; // count ≥ 1，playWeeks 一定不是空的
  }

  /** 已打的次數：打球週早於 currentWeek 的數量，最多 count。 */
  playedCount(currentWeek: WeekOf): number {
    return this.playWeeks.filter((week) => week.isBefore(currentWeek)).length;
  }

  /** 這週是不是季的打球週（季內、沒暫停）。 */
  isPlayWeek(week: WeekOf): boolean {
    return this.playWeeks.some((w) => w.equals(week));
  }

  addMember(playerId: PlayerId, now: Date) {
    this.requireMemberNotAdded(playerId);

    this._memberIds.push(playerId);
    this.record(new SeasonMemberAdded(this.id.value, playerId.value, now));
  }

  private requireMemberNotAdded(playerId: PlayerId): void {
    if (this._memberIds.some((id) => id.equals(playerId))) {
      throw new AlreadySeasonMemberError(playerId.value);
    }
  }

  pause(week: WeekOf, currentWeek: WeekOf, now: Date) {
    this.requireNotPaused(week);
    this.requireIsPlayWeek(week);
    this.requireWeekIsNotBeforeCurrent(week, currentWeek);

    this._pausedWeeks.push(week);
    this.record(new SeasonWeekPaused(this.id.value, week.toString(), now));
  }

  private requireWeekIsNotBeforeCurrent(week: WeekOf, currentWeek: WeekOf) {
    if (week.isBefore(currentWeek)) {
      throw new CannotPauseError(week.toString(), 'already-played');
    }
  }

  private requireIsPlayWeek(week: WeekOf) {
    if (!this.isPlayWeek(week)) {
      throw new CannotPauseError(week.toString(), 'not-a-play-week');
    }
  }

  private requireNotPaused(week: WeekOf) {
    if (this.isPaused(week)) {
      throw new CannotPauseError(week.toString(), 'already-paused');
    }
  }
}

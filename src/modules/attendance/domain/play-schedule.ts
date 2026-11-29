import { ValueObject } from '../../../shared/domain/index.js';
import { WeekOf } from './week-of.js';
import { startOfTaipeiDay, taipeiIsoWeekday } from './taipei-time.js';

type PlayWeekDay = number;

export class PlaySchedule extends ValueObject<PlayWeekDay> {
  private constructor(weekDay: PlayWeekDay) {
    super(weekDay);
  }

  static weekly(weekDay: number): PlaySchedule {
    this.requireInteger(weekDay);
    this.requireInWeekDay(weekDay);

    return new PlaySchedule(weekDay);
  }

  private static requireInteger(value: number) {
    if (!Number.isInteger(value)) {
      throw new Error(`Value "${value}" must be an integer`);
    }
  }

  private static requireInWeekDay(weekDay: number): void {
    if (weekDay < 1 || weekDay > 7) {
      throw new Error(`WeekDay "${weekDay}" must be between 1 and 7.`);
    }
  }

  get playWeekDay(): PlayWeekDay {
    return this.props;
  }

  sessionWeekFor(now: Date): WeekOf {
    const currentWeek = WeekOf.containing(now);
    return taipeiIsoWeekday(now) > this.playWeekDay
      ? currentWeek.next()
      : currentWeek;
  }

  /**
   * 台北日期（`YYYY-MM-DD`）是打球日的話，回它所在的週；不是打球日回 `null`。
   * 跟 `sessionWeekFor` 不同，不會往後找下一個打球日：`/pause`、`/resume` 指定的日期要剛好是打球日。
   */
  playWeekOn(date: string): WeekOf | null {
    const day = startOfTaipeiDay(date);
    return taipeiIsoWeekday(day) === this.playWeekDay
      ? WeekOf.containing(day)
      : null;
  }

  playDateOf(week: WeekOf): string {
    return week.dateOf(this.playWeekDay);
  }
}

export const PLAY_SCHEDULE = PlaySchedule.weekly(3);

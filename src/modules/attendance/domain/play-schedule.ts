import { ValueObject } from '../../../shared/domain/index.js';
import { WeekOf } from './week-of.js';
import { taipeiIsoWeekday } from './taipei-time.js';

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

  playDateOf(week: WeekOf): string {
    return week.dateOf(this.playWeekDay);
  }
}

export const PLAY_SCHEDULE = PlaySchedule.weekly(3);

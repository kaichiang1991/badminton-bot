import { ValueObject } from '../../../shared/domain/index.js';
import { WeekOf } from './week-of.js';
import { taipeiIsoWeekday } from './taipei-time.js';

type PlayWeekDay = number;
class PlaySchedule extends ValueObject<PlayWeekDay> {
  static weekly(weekDay: number): PlaySchedule {
    this.requireInteger(weekDay);
    this.requireInWeekDay(weekDay);

    return new PlaySchedule(weekDay);
  }

  static requireInteger(value: unknown): asserts value is number {
    if (Number.isNaN(value) || !Number.isInteger(value)) {
      throw new Error('Value must be an integer');
    }
  }

  static requireInWeekDay(weekDay: number): void {
    if (weekDay < 1 || weekDay > 7) {
      throw new Error('WeekDay must be between 1 and 7');
    }
  }

  get playDay(): PlayWeekDay {
    return this.props;
  }

  sessionWeekFor(now: Date) {
    if (taipeiIsoWeekday(now) > this.playDay) {
      return WeekOf.containing(now).next();
    }

    return WeekOf.containing(now);
  }
}

const PLAY_SCHEDULE = PlaySchedule.weekly(3);

describe('PlaySchedule', () => {
  it('create play schedule with week day', () => {
    expect(PlaySchedule.weekly(1)).toBeInstanceOf(PlaySchedule);
    expect(PlaySchedule.weekly(7)).toBeInstanceOf(PlaySchedule);
  });

  it('throws error when week day is not between 1 and 7', () => {
    expect(() => PlaySchedule.weekly(0)).toThrow();
    expect(() => PlaySchedule.weekly(8)).toThrow();
  });

  it('throws error when week day is invalid', () => {
    expect(() => PlaySchedule.weekly(NaN)).toThrow();
    expect(() => PlaySchedule.weekly(3.5)).toThrow();
  });

  it('shows playDay with number 1 - 7', () => {
    expect(PlaySchedule.weekly(1).playDay).toBe(1);
    expect(PlaySchedule.weekly(7).playDay).toBe(7);
  });

  it.each([
    ['Monday', '2026-11-22T16:00:00Z', '2026-W48'],
    ['Wednesday 23:59', '2026-11-25T15:59:59Z', '2026-W48'],
    ['Thursday 00:00', '2026-11-25T16:00:00Z', '2026-W49'],
    ['Sunday 23:59', '2026-11-29T15:59:59Z', '2026-W49'],
  ])('plays on Wednesday: %s (Taipei) → %s', (_, iso, expected) => {
    expect(
      PlaySchedule.weekly(3).sessionWeekFor(new Date(iso)).toString(),
    ).toBe(expected);
  });

  it('PLAY_SCHEDULE set to 3 by now', () => {
    expect(PLAY_SCHEDULE.playDay).toBe(3);
  });
});

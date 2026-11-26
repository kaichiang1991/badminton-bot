import { ValueObject } from '../../../shared/domain/index.js';
import { WeekOf } from './week-of.js';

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
    return WeekOf.containing(now);
  }
}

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

  describe('SessionWeekFor', () => {
    it('shows this week before play day', () => {
      const now = new Date('2026-11-23T00:00:00Z');
      const schedule = PlaySchedule.weekly(3);
      expect(
        schedule.sessionWeekFor(now).equals(WeekOf.parse('2026-W48')),
      ).toBe(true);
    });
  });
});

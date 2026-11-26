import { ValueObject } from '../../../shared/domain/index.js';

type PlayWeekDay = number;
class PlaySchedule extends ValueObject<PlayWeekDay> {
  // constructor(weekDay: number) {
  //   super(weekDay);
  // }
  static weekly(weekDay: number): PlaySchedule {
    return new PlaySchedule(this.requireInWeekDay(weekDay));
  }

  static requireInWeekDay(weekDay: number): number {
    if (weekDay < 1 || weekDay > 7) {
      throw new Error('weekDay must be between 1 and 7');
    }
    return weekDay;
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
});

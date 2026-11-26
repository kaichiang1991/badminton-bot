import { ValueObject } from '../../../shared/domain/index.js';

type PlayWeekDay = number;
class PlaySchedule extends ValueObject<PlayWeekDay> {
  // constructor(weekDay: number) {
  //   super(weekDay);
  // }
  static weekly(weekDay: number): PlaySchedule {
    return new PlaySchedule(weekDay);
  }
}

describe('PlaySchedule', () => {
  it('create play schedule with week day', () => {
    expect(PlaySchedule.weekly(1)).toBeInstanceOf(PlaySchedule);
    expect(PlaySchedule.weekly(7)).toBeInstanceOf(PlaySchedule);
  });
});

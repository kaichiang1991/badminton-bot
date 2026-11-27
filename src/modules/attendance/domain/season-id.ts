import { ValueObject } from '../../../shared/domain/index.js';

/**
 * 季的識別。
 *
 * 不用 groupId + firstWeek 組成：reschedule 會改 firstWeek，id 不能跟著變。
 * 這裡只包裝字串，產生方式由 application 層注入（比照 PlayerId）。
 */
export class SeasonId extends ValueObject<string> {
  private constructor(value: string) {
    super(value);
  }

  static of(value: string): SeasonId {
    if (value.trim().length === 0) {
      throw new Error('SeasonId cannot be empty');
    }
    return new SeasonId(value);
  }

  get value(): string {
    return this.props;
  }

  toString(): string {
    return this.props;
  }
}

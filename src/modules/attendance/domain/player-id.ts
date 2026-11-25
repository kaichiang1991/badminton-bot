import { ValueObject } from '../../../shared/domain/index.js';

/**
 * 球員的識別。
 *
 * 這裡只包裝字串、不產生 id：產生方式（例如 crypto.randomUUID）由 application 層注入，
 * 測試才能固定 id。
 */
export class PlayerId extends ValueObject<string> {
  private constructor(value: string) {
    super(value);
  }

  static of(value: string): PlayerId {
    if (value.trim().length === 0) {
      throw new Error('PlayerId cannot be empty');
    }
    return new PlayerId(value);
  }

  get value(): string {
    return this.props;
  }

  toString(): string {
    return this.props;
  }
}

import { ValueObject } from '../../../shared/domain/index.js';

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

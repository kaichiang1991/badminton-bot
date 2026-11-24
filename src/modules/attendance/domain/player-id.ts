import { ValueObject } from '../../../shared/domain/index.js';

/** 球員 ID。由系統產生，不等於 LINE userId（Guest 沒有 LINE 帳號）。 */
export class PlayerId extends ValueObject<string> {
  private constructor(value: string) {
    super(value);
  }

  static of(value: string): PlayerId {
    const trimmed = value?.trim();
    if (!trimmed) throw new Error('PlayerId 不可為空');
    return new PlayerId(trimmed);
  }

  static generate(): PlayerId {
    return new PlayerId(globalThis.crypto.randomUUID());
  }

  get value(): string {
    return this.props;
  }
}

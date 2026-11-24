import { ValueObject } from '../../../shared/domain/index.js';

/** LINE 群組 ID（webhook event 的 source.groupId）。 */
export class GroupId extends ValueObject<string> {
  private constructor(value: string) {
    super(value);
  }

  static of(value: string): GroupId {
    const trimmed = value?.trim();
    if (!trimmed) throw new Error('GroupId 不可為空');
    return new GroupId(trimmed);
  }

  get value(): string {
    return this.props;
  }
}

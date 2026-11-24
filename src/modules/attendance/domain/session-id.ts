import { ValueObject } from '../../../shared/domain/index.js';
import { WeekOf } from './week-of.js';

/** 場次 ID：一個群組一週一場，所以由 groupId + 週組成。 */
export class SessionId extends ValueObject<{ groupId: string; week: string }> {
  private constructor(groupId: string, week: string) {
    super({ groupId, week });
  }

  static of(groupId: string, week: WeekOf): SessionId {
    const trimmed = groupId?.trim();
    if (!trimmed) throw new Error('groupId 不可為空');
    return new SessionId(trimmed, week.value);
  }

  get groupId(): string {
    return this.props.groupId;
  }

  get week(): WeekOf {
    return WeekOf.parse(this.props.week);
  }

  /** 給 repository 當 key 用，例如 "C123:2026-W48"。 */
  get value(): string {
    return `${this.props.groupId}:${this.props.week}`;
  }
}

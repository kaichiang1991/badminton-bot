import { ValueObject } from '../../../shared/domain/index.js';
import { WeekOf } from './week-of.js';

type SessionIdProps = { groupId: string; week: string };

/**
 * 場次的識別：某群組的某一週（一週一場），例如 `C123:2026-W48`。
 *
 * - groupId 是字串：跨 context 只傳 ID，不 import group context 的 GroupId。
 * - 週存成字串而不是 WeekOf：ValueObject.equals 用 JSON.stringify 比較，
 *   props 只放基本型別，比較結果才不會依賴 WeekOf 的內部欄位。需要時由 `week` getter 轉回 WeekOf。
 */
export class SessionId extends ValueObject<SessionIdProps> {
  private constructor(props: SessionIdProps) {
    super(props);
  }

  static of(groupId: string, week: WeekOf): SessionId {
    if (groupId.trim().length === 0) {
      throw new Error('groupId cannot be empty');
    }
    return new SessionId({ groupId, week: week.toString() });
  }

  get groupId(): string {
    return this.props.groupId;
  }

  get week(): WeekOf {
    return WeekOf.parse(this.props.week);
  }

  toString(): string {
    return `${this.props.groupId}:${this.props.week}`;
  }
}

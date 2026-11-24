import { AggregateRoot } from '../../../shared/domain/index.js';
import { GroupId } from './group-id.js';
import { BotJoinedGroup, BotLeftGroup } from './group.events.js';

export type GroupStatus = 'active' | 'left';

/** 聚合根：bot 所在的一個 LINE 群組。 */
export class Group extends AggregateRoot<GroupId> {
  private constructor(
    id: GroupId,
    private _status: GroupStatus,
    readonly joinedAt: Date,
  ) {
    super(id);
  }

  /** bot 被邀請進群組（工廠方法，會產生領域事件）。 */
  static join(id: GroupId, now = new Date()): Group {
    const group = new Group(id, 'active', now);
    group.record(new BotJoinedGroup(id.value));
    return group;
  }

  /** 從資料庫還原，不產生事件。 */
  static restore(props: {
    id: GroupId;
    status: GroupStatus;
    joinedAt: Date;
  }): Group {
    return new Group(props.id, props.status, props.joinedAt);
  }

  get status(): GroupStatus {
    return this._status;
  }

  get isActive(): boolean {
    return this._status === 'active';
  }

  /** bot 被踢出或離開群組。重複呼叫不會重複產生事件。 */
  leave(): void {
    if (!this.isActive) return;
    this._status = 'left';
    this.record(new BotLeftGroup(this.id.value));
  }

  /** 被踢出後又被邀請回來。 */
  rejoin(): void {
    if (this.isActive) return;
    this._status = 'active';
    this.record(new BotJoinedGroup(this.id.value));
  }
}

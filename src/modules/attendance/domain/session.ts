import { AggregateRoot } from '../../../shared/domain/index.js';
import { Attendance } from './attendance.js';
import {
  AlreadyRegisteredError,
  NotRegisteredError,
} from './attendance.errors.js';
import { PlayerId } from './player-id.js';
import { SessionId } from './session-id.js';
import { PlayerCancelled, PlayerRegistered } from './session.events.js';
import { WeekOf } from './week-of.js';

/**
 * 聚合根：一個群組某一週的打球場次（一週一場）。
 * 不變條件：
 *  - 同一個球員不能重複報名
 *  - 只能取消已報名的球員
 *  - 取消後可以再報名
 * 只用 PlayerId 引用球員，不持有 Player 物件。
 */
export class Session extends AggregateRoot<SessionId> {
  private constructor(
    id: SessionId,
    private readonly attendances: Map<string, Attendance>,
  ) {
    super(id);
  }

  /** 本週第一個報名時建立。 */
  static open(groupId: string, week: WeekOf): Session {
    return new Session(SessionId.of(groupId, week), new Map());
  }

  static restore(props: { id: SessionId; attendances: Attendance[] }): Session {
    return new Session(
      props.id,
      new Map(props.attendances.map((a) => [a.playerId.value, a])),
    );
  }

  get groupId(): string {
    return this.id.groupId;
  }

  get week(): WeekOf {
    return this.id.week;
  }

  /** 全部紀錄（含已取消），給 repository 存檔用。 */
  get allAttendances(): readonly Attendance[] {
    return [...this.attendances.values()];
  }

  /**
   * 報名。registeredBy 是發訊息的人：自己報名時等於 playerId，代報時是代報者。
   */
  register(
    playerId: PlayerId,
    registeredBy: PlayerId = playerId,
    now = new Date(),
  ): void {
    const existing = this.attendances.get(playerId.value);
    if (existing?.isRegistered)
      throw new AlreadyRegisteredError(playerId.value);

    if (existing) {
      existing.reregister(registeredBy, now);
    } else {
      this.attendances.set(
        playerId.value,
        Attendance.register(playerId, registeredBy, now),
      );
    }
    this.record(
      new PlayerRegistered(this.id.value, playerId.value, registeredBy.value),
    );
  }

  cancel(playerId: PlayerId): void {
    const existing = this.attendances.get(playerId.value);
    if (!existing?.isRegistered) throw new NotRegisteredError(playerId.value);

    existing.cancel();
    this.record(new PlayerCancelled(this.id.value, playerId.value));
  }

  /** 目前報名中的球員，依報名時間排序。 */
  roster(): PlayerId[] {
    return this.allAttendances
      .filter((a) => a.isRegistered)
      .sort((a, b) => a.registeredAt.getTime() - b.registeredAt.getTime())
      .map((a) => a.playerId);
  }
}

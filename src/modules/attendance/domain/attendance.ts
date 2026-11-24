import { Entity } from '../../../shared/domain/index.js';
import { PlayerId } from './player-id.js';

export type AttendanceStatus = 'registered' | 'cancelled';

/**
 * 實體：某個球員在某一場的報名紀錄。
 * 身分是 PlayerId（同一場裡一人一筆）；只能透過 Session 修改，離開 Session 沒有意義。
 */
export class Attendance extends Entity<PlayerId> {
  private constructor(
    playerId: PlayerId,
    private _registeredBy: PlayerId,
    private _registeredAt: Date,
    private _status: AttendanceStatus,
  ) {
    super(playerId);
  }

  static register(
    playerId: PlayerId,
    registeredBy: PlayerId,
    now: Date,
  ): Attendance {
    return new Attendance(playerId, registeredBy, now, 'registered');
  }

  static restore(props: {
    playerId: PlayerId;
    registeredBy: PlayerId;
    registeredAt: Date;
    status: AttendanceStatus;
  }): Attendance {
    return new Attendance(
      props.playerId,
      props.registeredBy,
      props.registeredAt,
      props.status,
    );
  }

  get playerId(): PlayerId {
    return this.id;
  }

  get registeredBy(): PlayerId {
    return this._registeredBy;
  }

  get registeredAt(): Date {
    return this._registeredAt;
  }

  get status(): AttendanceStatus {
    return this._status;
  }

  get isRegistered(): boolean {
    return this._status === 'registered';
  }

  /** 只給 Session 呼叫；不變條件由 Session 檢查。 */
  cancel(): void {
    this._status = 'cancelled';
  }

  /** 取消後又報名：時間更新，所以會排到名單最後。只給 Session 呼叫。 */
  reregister(registeredBy: PlayerId, now: Date): void {
    this._status = 'registered';
    this._registeredBy = registeredBy;
    this._registeredAt = now;
  }
}

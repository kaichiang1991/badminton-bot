import { AggregateRoot } from '../../../shared/domain/index.js';
import { SessionId } from './session-id.js';
import {
  AttendanceCanceled,
  AttendanceRegistered,
  SessionOpened,
} from './session-events.js';
import { PlayerId } from './player-id.js';
import { Attendance } from './attendance.js';
import {
  AlreadyRegisteredError,
  NotRegisteredError,
} from './session-errors.js';

export class Session extends AggregateRoot<SessionId> {
  private attendances: Attendance[] = [];

  get roster(): Attendance[] {
    return [...this.attendances].sort(
      (a, b) => a.registeredAt.getTime() - b.registeredAt.getTime(),
    );
  }

  private constructor(sessionId: SessionId) {
    super(sessionId);
  }

  /**
   * 開場，並依序幫季租成員報名（registeredAt 都是 openAt）。
   *
   * roster 是穩定排序：同時間的報名維持放入順序，所以季租成員照傳入順序排，
   * 之後同一時間 register 的人排在他們後面。
   * 重用 register：重複的 id 會丟 AlreadyRegisteredError（呼叫端保證不重複，
   * open 是 factory，丟錯時外面拿不到報名一半的 session）。
   */
  static open(
    sessionId: SessionId,
    openAt: Date,
    seasonMemberIds: PlayerId[] = [],
  ): Session {
    const session = new Session(sessionId);
    session.record(new SessionOpened(sessionId.toString(), openAt));
    for (const playerId of seasonMemberIds) {
      session.register(playerId, openAt);
    }
    return session;
  }

  static restore(params: {
    id: SessionId;
    attendances: Attendance[];
  }): Session {
    const session = new Session(params.id);
    session.attendances = [...params.attendances];
    return session;
  }

  register(playerId: PlayerId, now: Date): void {
    this.requireNotRegistered(playerId);

    this.attendances.push(Attendance.of(playerId, now));
    this.record(
      new AttendanceRegistered(this.id.toString(), playerId.value, now),
    );
  }

  private requireNotRegistered(playerId: PlayerId): void {
    if (this.attendances.some((attendance) => attendance.id.equals(playerId))) {
      throw new AlreadyRegisteredError(playerId.value);
    }
  }

  cancel(playerId: PlayerId, now: Date): void {
    const index = this.requireRegistered(playerId);

    this.attendances.splice(index, 1);
    this.record(
      new AttendanceCanceled(this.id.toString(), playerId.value, now),
    );
  }

  private requireRegistered(playerId: PlayerId): number {
    const index = this.attendances.findIndex((a) => a.id.equals(playerId));
    if (index === -1) {
      throw new NotRegisteredError(playerId.value);
    }
    return index;
  }
}

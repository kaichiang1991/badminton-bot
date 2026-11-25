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

  static open(sessionId: SessionId, openAt: Date): Session {
    const session = new Session(sessionId);
    session.record(new SessionOpened(sessionId.toString(), openAt));
    return session;
  }

  /** 從 repository 還原，不驗證、不記錄事件。 */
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

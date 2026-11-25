import { AggregateRoot } from '../../../shared/domain/index.js';
import { SessionId } from './session-id.js';
import {
  AttendanceCancelled,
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

  private constructor(sessionId: SessionId) {
    super(sessionId);
  }

  static open(sessionId: SessionId, openAt: Date): Session {
    const session = new Session(sessionId);
    session.record(new SessionOpened(sessionId.toString(), openAt));
    return session;
  }

  register(playerId: PlayerId, now: Date): void {
    this.requiredNotRegistered(playerId);

    this.attendances.push(Attendance.of(playerId, now));
    this.record(
      new AttendanceRegistered(this.id.toString(), playerId.value, now),
    );
  }

  requiredNotRegistered(playerId: PlayerId) {
    if (this.attendances.some((attendance) => attendance.id.equals(playerId))) {
      throw new AlreadyRegisteredError(playerId.value);
    }
  }

  cancel(playerId: PlayerId, now: Date) {
    const index = this.requiredPlayerRegistered(playerId);

    this.attendances.splice(index, 1);
    this.record(
      new AttendanceCancelled(this.id.toString(), playerId.value, now),
    );
  }

  private requiredPlayerRegistered(playerId: PlayerId) {
    const index = this.attendances.findIndex((a) => a.id.equals(playerId));
    if (index === -1) {
      throw new NotRegisteredError(playerId.value);
    }
    return index;
  }
}

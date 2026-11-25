import { AggregateRoot } from '../../../shared/domain/index.js';
import { SessionId } from './session-id.js';
import { AttendanceRegistered, SessionOpened } from './session-events.js';
import { PlayerId } from './player-id.js';
import { Attendance } from './attendance.js';

export class Session extends AggregateRoot<SessionId> {
  readonly attendances: Attendance[];

  private constructor(sessionId: SessionId) {
    super(sessionId);
    this.attendances = [];
  }

  static open(sessionId: SessionId, openAt: Date): Session {
    const session = new Session(sessionId);
    session.record(new SessionOpened(sessionId.toString(), openAt));
    return session;
  }

  register(playerId: PlayerId, occurredAt: Date) {
    this.attendances.push(Attendance.of(playerId, occurredAt));
    this.record(
      new AttendanceRegistered(this.id.toString(), playerId.value, occurredAt),
    );
  }
}

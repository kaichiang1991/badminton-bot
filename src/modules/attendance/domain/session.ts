import { AggregateRoot } from '../../../shared/domain/index.js';
import { SessionId } from './session-id.js';
import { SessionOpened } from './session-events.js';

export class Session extends AggregateRoot<SessionId> {
  private constructor(sessionId: SessionId) {
    super(sessionId);
  }

  static open(sessionId: SessionId, openAt: Date): Session {
    const session = new Session(sessionId);
    session.record(new SessionOpened(sessionId.toString(), openAt));
    return session;
  }
}

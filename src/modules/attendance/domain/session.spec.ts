import { SessionId } from './session-id.js';
import { WeekOf } from './week-of.js';
import { AggregateRoot } from '../../../shared/domain/index.js';
import { SessionOpened } from './session-events.js';

class Session extends AggregateRoot<SessionId> {
  private constructor(sessionId: SessionId) {
    super(sessionId);
  }

  static open(sessionId: SessionId, openAt: Date) {
    const session = new Session(sessionId);
    session.recordOpened(session, sessionId, openAt);
    return session;
  }

  private recordOpened(session: Session, sessionId: SessionId, openAt: Date) {
    session.record(new SessionOpened(sessionId.toString(), openAt));
  }
}

const sessionId = SessionId.of('C123', WeekOf.parse('2026-W48'));
const now = new Date('2026-11-25T04:00:00Z');

describe('Session', () => {
  it('opens a session', () => {
    const session = Session.open(sessionId, now);

    expect(session.id.equals(sessionId)).toBe(true);

    const events = session.pullEvents();
    expect(events).toHaveLength(1);
    expect(events[0]).toBeInstanceOf(SessionOpened);
    expect(events[0]).toMatchObject({
      eventName: 'SessionOpened',
      sessionId: 'C123:2026-W48',
      occurredAt: now,
    });
  });
});

import { SessionId } from './session-id.js';
import { WeekOf } from './week-of.js';
import { AggregateRoot } from '../../../shared/domain/index.js';

class Session extends AggregateRoot<SessionId> {
  private constructor(sessionId: SessionId) {
    super(sessionId);
  }

  static open(sessionId: SessionId, openAt: Date) {
    return new Session(sessionId);
  }
}

const sessionId = SessionId.of('C123', WeekOf.parse('2026-W48'));
const now = new Date('2026-11-25T04:00:00Z');

describe('Session', () => {
  it('opens a session', () => {
    const session = Session.open(sessionId, now);
    expect(session.id.equals(sessionId)).toBe(true);
  });
});

import { SessionId } from './session-id.js';
import { WeekOf } from './week-of.js';
import { AttendanceRegistered, SessionOpened } from './session-events.js';
import { Session } from './session.js';
import { PlayerId } from './player-id.js';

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

  it('register a player', () => {
    const session = Session.open(sessionId, now);
    session.pullEvents();

    session.register(PlayerId.of('P1'), now);
    expect(session.attendances).toHaveLength(1);

    const events = session.pullEvents();
    expect(events).toHaveLength(1);
    expect(events[0]).toBeInstanceOf(AttendanceRegistered);
    expect(events[0]).toMatchObject({
      eventName: 'AttendanceRegistered',
      sessionId: 'C123:2026-W48',
      playerId: 'P1',
      occurredAt: now,
    });
  });
});

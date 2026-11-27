import { SessionId } from './session-id.js';
import { WeekOf } from './week-of.js';
import {
  AttendanceCanceled,
  AttendanceRegistered,
  SessionOpened,
} from './session-events.js';
import { Session } from './session.js';
import { PlayerId } from './player-id.js';
import {
  AlreadyRegisteredError,
  NotRegisteredError,
} from './session-errors.js';
import { Attendance } from './attendance.js';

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

  describe('open with season members', () => {
    const p = (value: string) => PlayerId.of(value);
    const later = new Date('2026-11-25T05:00:00Z');

    it('opens an empty session when no season members are given', () => {
      const session = Session.open(sessionId, now, []);

      expect(session.roster).toEqual([]);
      expect(session.pullEvents().map((e) => e.eventName)).toEqual([
        'SessionOpened',
      ]);
    });

    it('registers season members in the given order at openAt', () => {
      const session = Session.open(sessionId, now, [p('P2'), p('P1')]);

      expect(session.roster.map((a) => a.id.value)).toEqual(['P2', 'P1']);
      expect(session.roster.map((a) => a.registeredAt)).toEqual([now, now]);
    });

    it('records SessionOpened followed by one AttendanceRegistered per member', () => {
      const events = Session.open(sessionId, now, [p('P2'), p('P1')]).pullEvents();

      expect(events.map((e) => e.eventName)).toEqual([
        'SessionOpened',
        'AttendanceRegistered',
        'AttendanceRegistered',
      ]);
      expect(events[1]).toMatchObject({
        sessionId: 'C123:2026-W48',
        playerId: 'P2',
        occurredAt: now,
      });
      expect(events[2]).toMatchObject({ playerId: 'P1' });
    });

    it('puts a player registered at the same time after the season members', () => {
      // Step 7：開場後立刻幫觸發者 register，時間和 openAt 相同，靠穩定排序排在最後
      const session = Session.open(sessionId, now, [p('P1'), p('P2')]);

      session.register(p('P3'), now);

      expect(session.roster.map((a) => a.id.value)).toEqual(['P1', 'P2', 'P3']);
    });

    it('puts a player registered later after the season members', () => {
      const session = Session.open(sessionId, now, [p('P1'), p('P2')]);

      session.register(p('P3'), later);

      expect(session.roster.map((a) => a.id.value)).toEqual(['P1', 'P2', 'P3']);
    });

    it('lets a season member cancel', () => {
      const session = Session.open(sessionId, now, [p('P1'), p('P2')]);

      session.cancel(p('P1'), later);

      expect(session.roster.map((a) => a.id.value)).toEqual(['P2']);
    });

    it('rejects duplicated season member ids', () => {
      expect(() => Session.open(sessionId, now, [p('P1'), p('P1')])).toThrow(
        AlreadyRegisteredError,
      );
    });
  });

  it('register a player', () => {
    const session = Session.open(sessionId, now);
    session.pullEvents();

    session.register(PlayerId.of('P1'), now);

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

  it('reject duplicate registration', () => {
    const session = Session.open(sessionId, now);
    session.register(PlayerId.of('P1'), now);

    expect(() => session.register(PlayerId.of('P1'), now)).toThrow(
      AlreadyRegisteredError,
    );
  });

  it('cancel a player', () => {
    const session = Session.open(sessionId, now);
    session.register(PlayerId.of('P1'), now);
    session.pullEvents();

    session.cancel(PlayerId.of('P1'), now);

    const events = session.pullEvents();
    expect(events).toHaveLength(1);
    expect(events[0]).toBeInstanceOf(AttendanceCanceled);
    expect(events[0]).toMatchObject({
      eventName: 'AttendanceCanceled',
      sessionId: 'C123:2026-W48',
      playerId: 'P1',
      occurredAt: now,
    });
  });

  it('reject cancellation of non-registered player', () => {
    const session = Session.open(sessionId, now);
    session.pullEvents();

    expect(() => session.cancel(PlayerId.of('P1'), now)).toThrow(
      NotRegisteredError,
    );
  });

  describe('roster', () => {
    const later = new Date(now.getTime() + 1000);

    it('lists roster in registration order, re-registration goes last', () => {
      const session = Session.open(sessionId, now);
      session.register(PlayerId.of('P1'), now);
      session.register(PlayerId.of('P2'), now);
      session.cancel(PlayerId.of('P1'), now);
      session.register(PlayerId.of('P1'), later);

      expect(session.roster).toHaveLength(2);
      expect(session.roster.map((a) => a.id.value)).toEqual(['P2', 'P1']);
      expect(session.roster[1]?.registeredAt).toBe(later);
    });

    it('roster is immutable', () => {
      const session = Session.open(sessionId, now);
      const attendances = session.roster;

      attendances.push(Attendance.of(PlayerId.of('P1'), later));
      expect(session.roster).toHaveLength(0);
    });
  });

  it('restores from repository without recording events', () => {
    const session = Session.restore({
      id: sessionId,
      attendances: [
        Attendance.of(PlayerId.of('P1'), now),
        Attendance.of(PlayerId.of('P2'), now),
      ],
    });

    expect(session.id.equals(sessionId)).toBe(true);
    expect(session.pullEvents()).toHaveLength(0);
    expect(session.roster.map((a) => a.id.value)).toEqual(['P1', 'P2']);
  });

  it('restore copies the given attendances', () => {
    const attendances = [Attendance.of(PlayerId.of('P1'), now)];
    const session = Session.restore({ id: sessionId, attendances });

    attendances.push(Attendance.of(PlayerId.of('P2'), now));
    expect(session.roster).toHaveLength(1);
  });
});

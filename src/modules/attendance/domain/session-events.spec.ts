import type { DomainEvent } from '../../../shared/domain/index.js';
import { AttendanceCancelled, AttendanceRegistered, SessionOpened } from './session-events.js';

describe('Session events', () => {
  const now = new Date('2026-11-25T04:00:00Z');

  it('SessionOpened keeps its name and payload', () => {
    const event = new SessionOpened('C123:2026-W48', now);
    expect(event).toMatchObject({
      eventName: 'SessionOpened',
      sessionId: 'C123:2026-W48',
      occurredAt: now,
    });
  });

  it('AttendanceRegistered keeps its name and payload', () => {
    const event = new AttendanceRegistered('C123:2026-W48', 'P1', now);
    expect(event).toMatchObject({
      eventName: 'AttendanceRegistered',
      sessionId: 'C123:2026-W48',
      playerId: 'P1',
      occurredAt: now,
    });
  });

  it('AttendanceCancelled keeps its name and payload', () => {
    const event = new AttendanceCancelled('C123:2026-W48', 'P1', now);
    expect(event).toMatchObject({
      eventName: 'AttendanceCancelled',
      sessionId: 'C123:2026-W48',
      playerId: 'P1',
      occurredAt: now,
    });
  });

  it('can be handled as DomainEvent', () => {
    // 缺少 DomainEvent 要求的欄位時，這兩行會編譯失敗
    const events: DomainEvent[] = [
      new SessionOpened('C123:2026-W48', now),
      new AttendanceRegistered('C123:2026-W48', 'P1', now),
      new AttendanceCancelled('C123:2026-W48', 'P1', now),
    ];
    expect(events.map((e) => e.eventName)).toEqual([
      'SessionOpened',
      'AttendanceRegistered',
      'AttendanceCancelled',
    ]);
  });
});

import { Attendance } from './attendance.js';
import { PlayerId } from './player-id.js';

describe('Attendance', () => {
  const now = new Date('2026-11-25T04:00:00Z');

  it('keeps playerId and registeredAt', () => {
    const attendance = Attendance.of(PlayerId.of('P1'), now);
    expect(attendance.id.value).toBe('P1');
    expect(attendance.registeredAt).toBe(now);
  });

  it('equals by playerId, not by registeredAt', () => {
    const a = Attendance.of(PlayerId.of('P1'), now);
    const b = Attendance.of(PlayerId.of('P1'), new Date('2026-11-26T04:00:00Z'));
    const c = Attendance.of(PlayerId.of('P2'), now);
    expect(a.equals(b)).toBe(true);
    expect(a.equals(c)).toBe(false);
  });
});

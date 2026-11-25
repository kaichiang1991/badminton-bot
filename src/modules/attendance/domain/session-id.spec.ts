import { SessionId } from './session-id.js';
import { WeekOf } from './week-of.js';

describe('SessionId', () => {
  const week48 = WeekOf.parse('2026-W48');

  describe('of', () => {
    it('exposes groupId and week', () => {
      const id = SessionId.of('C123', week48);
      expect(id.groupId).toBe('C123');
      expect(id.week.equals(week48)).toBe(true);
    });

    it('formats as groupId:week', () => {
      expect(SessionId.of('C123', week48).toString()).toBe('C123:2026-W48');
    });

    it.each(['', '   '])('rejects blank groupId %j', (groupId) => {
      expect(() => SessionId.of(groupId, week48)).toThrow('groupId cannot be empty');
    });
  });

  describe('equals', () => {
    it('is equal for the same group and week', () => {
      expect(SessionId.of('C123', week48).equals(SessionId.of('C123', week48))).toBe(true);
    });

    it('is equal when the week comes from containing() or parse()', () => {
      // 台北 2026-11-25（週三）
      const fromTime = WeekOf.containing(new Date('2026-11-25T04:00:00Z'));
      expect(SessionId.of('C123', fromTime).equals(SessionId.of('C123', week48))).toBe(true);
    });

    it('is not equal for a different group', () => {
      expect(SessionId.of('C123', week48).equals(SessionId.of('C999', week48))).toBe(false);
    });

    it('is not equal for a different week', () => {
      const week47 = WeekOf.parse('2026-W47');
      expect(SessionId.of('C123', week48).equals(SessionId.of('C123', week47))).toBe(false);
    });
  });
});

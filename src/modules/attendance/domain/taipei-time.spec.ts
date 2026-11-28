import {
  isoWeekdayOfUtc,
  startOfTaipeiDay,
  taipeiIsoWeekday,
  toTaipeiFields,
} from './taipei-time.js';

describe('taipei-time', () => {
  describe('toTaipeiFields', () => {
    it('exposes Taipei date fields through UTC getters', () => {
      // UTC 2026-11-25 16:00 = 台北 2026-11-26 00:00
      const fields = toTaipeiFields(new Date('2026-11-25T16:00:00Z'));
      expect(fields.getUTCFullYear()).toBe(2026);
      expect(fields.getUTCMonth()).toBe(10);
      expect(fields.getUTCDate()).toBe(26);
      expect(fields.getUTCHours()).toBe(0);
    });

    it('rejects an invalid date', () => {
      expect(() => toTaipeiFields(new Date('nope'))).toThrow('Invalid date');
    });
  });

  describe('isoWeekdayOfUtc', () => {
    it('returns 1 for Monday and 7 for Sunday', () => {
      expect(isoWeekdayOfUtc(new Date('2026-11-23T00:00:00Z'))).toBe(1);
      expect(isoWeekdayOfUtc(new Date('2026-11-25T00:00:00Z'))).toBe(3);
      expect(isoWeekdayOfUtc(new Date('2026-11-29T00:00:00Z'))).toBe(7);
    });
  });

  describe('taipeiIsoWeekday', () => {
    it('switches to Thursday at 00:00 Taipei time', () => {
      // 台北 2026-11-25（週三）23:59:59
      expect(taipeiIsoWeekday(new Date('2026-11-25T15:59:59Z'))).toBe(3);
      // 台北 2026-11-26（週四）00:00:00，UTC 還是週三
      expect(taipeiIsoWeekday(new Date('2026-11-25T16:00:00Z'))).toBe(4);
    });

    it('returns 7 for Sunday and 1 for the following Monday', () => {
      // 台北 2026-11-29（週日）23:59:59
      expect(taipeiIsoWeekday(new Date('2026-11-29T15:59:59Z'))).toBe(7);
      // 台北 2026-11-30（週一）00:00:00
      expect(taipeiIsoWeekday(new Date('2026-11-29T16:00:00Z'))).toBe(1);
    });

    it('rejects an invalid date', () => {
      expect(() => taipeiIsoWeekday(new Date('nope'))).toThrow('Invalid date');
    });
  });

  describe('startOfTaipeiDay', () => {
    it('returns midnight of that day in Taipei', () => {
      // 台北 2026-12-02 00:00 = UTC 2026-12-01 16:00
      expect(startOfTaipeiDay('2026-12-02').toISOString()).toBe(
        '2026-12-01T16:00:00.000Z',
      );
    });

    it('stays on the same Taipei weekday', () => {
      // 2026-12-02 是週三；轉錯時區會變成週二或週四
      expect(taipeiIsoWeekday(startOfTaipeiDay('2026-12-02'))).toBe(3);
    });

    it('crosses the year boundary', () => {
      expect(startOfTaipeiDay('2027-01-01').toISOString()).toBe(
        '2026-12-31T16:00:00.000Z',
      );
    });

    it('throws for an invalid date', () => {
      expect(() => startOfTaipeiDay('abc')).toThrow('Invalid date');
      expect(() => startOfTaipeiDay('')).toThrow('Invalid date');
      expect(() => startOfTaipeiDay('2026-13-01')).toThrow('Invalid date');
    });
  });
});

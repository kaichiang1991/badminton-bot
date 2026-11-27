import { WeekOf } from './week-of.js';

describe('WeekOf', () => {
  describe('containing', () => {
    it('returns the ISO week of the given time', () => {
      const week = WeekOf.containing(new Date('2026-11-25T04:00:00Z'));
      expect(week.year).toBe(2026);
      expect(week.week).toBe(48);
      expect(week.toString()).toBe('2026-W48');
    });

    it('uses Taipei time: Monday 00:00 in Taipei starts a new week', () => {
      // 台北 2026-11-22（週日）23:59:59
      expect(WeekOf.containing(new Date('2026-11-22T15:59:59Z')).toString()).toBe('2026-W47');
      // 台北 2026-11-23（週一）00:00:00
      expect(WeekOf.containing(new Date('2026-11-22T16:00:00Z')).toString()).toBe('2026-W48');
    });

    it('puts late-December days into week 1 of the next year', () => {
      // 2025-12-29 是週一，和 2026-01-01（週四）同一週
      expect(WeekOf.containing(new Date('2025-12-29T04:00:00Z')).toString()).toBe('2026-W01');
    });

    it('puts early-January days into the last week of the previous year', () => {
      // 2027-01-01 是週五，和 2026-12-31（週四）同一週
      expect(WeekOf.containing(new Date('2026-12-31T04:00:00Z')).toString()).toBe('2026-W53');
      expect(WeekOf.containing(new Date('2027-01-01T04:00:00Z')).toString()).toBe('2026-W53');
      expect(WeekOf.containing(new Date('2027-01-04T04:00:00Z')).toString()).toBe('2027-W01');
    });

    it('rejects an invalid date', () => {
      expect(() => WeekOf.containing(new Date('nope'))).toThrow('Invalid date');
    });
  });

  describe('parse', () => {
    it('restores a week from its string form', () => {
      const week = WeekOf.parse('2026-W48');
      expect(week.year).toBe(2026);
      expect(week.week).toBe(48);
    });

    it('round-trips with toString', () => {
      expect(WeekOf.parse('2026-W01').toString()).toBe('2026-W01');
      expect(WeekOf.parse('2026-W53').toString()).toBe('2026-W53');
    });

    it.each(['abc', '2026-48', '2026-W4', '2026-W048', ' 2026-W48', '2026-w48'])(
      'rejects malformed string %j',
      (value) => {
        expect(() => WeekOf.parse(value)).toThrow('Invalid week');
      },
    );

    it('rejects week 0', () => {
      expect(() => WeekOf.parse('2026-W00')).toThrow('Invalid week');
    });

    it('rejects week 53 in a year that has only 52 weeks', () => {
      // 2027 年只有 52 週
      expect(() => WeekOf.parse('2027-W53')).toThrow('Invalid week');
      expect(() => WeekOf.parse('2026-W54')).toThrow('Invalid week');
    });
  });

  describe('next', () => {
    it('returns the following week in the same year', () => {
      expect(WeekOf.parse('2026-W48').next().toString()).toBe('2026-W49');
    });

    it('rolls over to week 1 of the next year after week 53', () => {
      // 2026 年有 53 週
      expect(WeekOf.parse('2026-W53').next().toString()).toBe('2027-W01');
    });

    it('rolls over to week 1 of the next year after week 52 in a 52-week year', () => {
      // 2025 年只有 52 週
      expect(WeekOf.parse('2025-W52').next().toString()).toBe('2026-W01');
    });

    it('matches the week containing the same time 7 days later', () => {
      const now = new Date('2026-12-30T04:00:00Z');
      const sevenDaysLater = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
      expect(WeekOf.containing(now).next().equals(WeekOf.containing(sevenDaysLater))).toBe(true);
    });

    it('does not change the original week', () => {
      const week = WeekOf.parse('2026-W48');
      week.next();
      expect(week.toString()).toBe('2026-W48');
    });
  });

  describe('compareTo', () => {
    it('is negative when this week is earlier in the same year', () => {
      expect(WeekOf.parse('2026-W47').compareTo(WeekOf.parse('2026-W48'))).toBeLessThan(0);
    });

    it('is positive when this week is later in the same year', () => {
      expect(WeekOf.parse('2026-W48').compareTo(WeekOf.parse('2026-W47'))).toBeGreaterThan(0);
    });

    it('is 0 for the same week', () => {
      expect(WeekOf.parse('2026-W48').compareTo(WeekOf.parse('2026-W48'))).toBe(0);
    });

    it('compares the year before the week', () => {
      // 2026-W53 的週數比 2027-W01 大，但年份較早
      const lastOf2026 = WeekOf.parse('2026-W53');
      const firstOf2027 = WeekOf.parse('2027-W01');
      expect(lastOf2026.compareTo(firstOf2027)).toBeLessThan(0);
      expect(firstOf2027.compareTo(lastOf2026)).toBeGreaterThan(0);
    });
  });

  describe('isBefore', () => {
    it('is true for an earlier week', () => {
      expect(WeekOf.parse('2026-W47').isBefore(WeekOf.parse('2026-W48'))).toBe(true);
    });

    it('is false for the same week', () => {
      expect(WeekOf.parse('2026-W48').isBefore(WeekOf.parse('2026-W48'))).toBe(false);
    });

    it('is false for a later week', () => {
      expect(WeekOf.parse('2026-W49').isBefore(WeekOf.parse('2026-W48'))).toBe(false);
    });

    it('is true across a year boundary', () => {
      expect(WeekOf.parse('2026-W53').isBefore(WeekOf.parse('2027-W01'))).toBe(true);
      expect(WeekOf.parse('2027-W01').isBefore(WeekOf.parse('2026-W53'))).toBe(false);
    });
  });

  describe('dateOf', () => {
    it.each([
      ['2026-W48', 1, '2026-11-23'],
      ['2026-W48', 3, '2026-11-25'],
      ['2026-W48', 7, '2026-11-29'],
      ['2026-W49', 3, '2026-12-02'],
      // W01 的週一可能在前一年：2026-W01 是 2025/12/29（一）～ 2026/1/4（日）
      ['2026-W01', 1, '2025-12-29'],
      ['2026-W01', 3, '2025-12-31'],
      // W53 的後半可能在下一年：2026-W53 是 2026/12/28（一）～ 2027/1/3（日）
      ['2026-W53', 3, '2026-12-30'],
      ['2026-W53', 7, '2027-01-03'],
    ])('%s weekday %i → %s', (week, weekday, expected) => {
      expect(WeekOf.parse(week).dateOf(weekday)).toBe(expected);
    });

    it('is the inverse of containing', () => {
      const week = WeekOf.parse('2027-W01');
      // 台北 2027/1/6（三）12:00
      expect(WeekOf.containing(new Date('2027-01-06T04:00:00Z')).equals(week)).toBe(true);
      expect(week.dateOf(3)).toBe('2027-01-06');
    });

    it.each([0, 8, 1.5, NaN])('throws for weekday %s', (weekday) => {
      expect(() => WeekOf.parse('2026-W48').dateOf(weekday)).toThrow();
    });
  });

  describe('equals', () => {
    it('is equal when year and week are the same', () => {
      const a = WeekOf.containing(new Date('2026-11-23T00:00:00Z'));
      const b = WeekOf.parse('2026-W48');
      expect(a.equals(b)).toBe(true);
    });

    it('is not equal for different weeks', () => {
      expect(WeekOf.parse('2026-W48').equals(WeekOf.parse('2026-W47'))).toBe(false);
    });
  });
});

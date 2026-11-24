import { WeekOf } from './week-of.js';

describe('WeekOf', () => {
  it('以台北時間、週一為一週開始', () => {
    // 台北 2026-11-22（日）23:59:59 → W47
    expect(WeekOf.containing(new Date('2026-11-22T15:59:59Z')).value).toBe(
      '2026-W47',
    );
    // 台北 2026-11-23（一）00:00 → W48
    expect(WeekOf.containing(new Date('2026-11-22T16:00:00Z')).value).toBe(
      '2026-W48',
    );
  });

  it('跨年依 ISO 規則：2027-01-01（五）屬於 2026-W53', () => {
    expect(WeekOf.containing(new Date('2027-01-01T04:00:00Z')).value).toBe(
      '2026-W53',
    );
    expect(WeekOf.containing(new Date('2027-01-04T04:00:00Z')).value).toBe(
      '2027-W01',
    );
  });

  it('parse 與 value 互轉；不存在的週會丟錯', () => {
    expect(WeekOf.parse('2026-W05').equals(WeekOf.of(2026, 5))).toBe(true);
    expect(() => WeekOf.parse('2026-48')).toThrow();
    expect(() => WeekOf.of(2027, 53)).toThrow(); // 2027 只有 52 週
  });
});

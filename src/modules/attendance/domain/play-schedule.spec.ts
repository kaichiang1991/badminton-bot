import { PLAY_SCHEDULE, PlaySchedule } from './play-schedule.js';
import { WeekOf } from './week-of.js';

describe('PlaySchedule', () => {
  it('throws error when week day is not between 1 and 7', () => {
    expect(() => PlaySchedule.weekly(0)).toThrow();
    expect(() => PlaySchedule.weekly(8)).toThrow();
  });

  it('throws error when week day is invalid', () => {
    expect(() => PlaySchedule.weekly(NaN)).toThrow();
    expect(() => PlaySchedule.weekly(3.5)).toThrow();
  });

  it('shows playDay with number 1 - 7', () => {
    expect(PlaySchedule.weekly(1).playWeekDay).toBe(1);
    expect(PlaySchedule.weekly(7).playWeekDay).toBe(7);
  });

  it.each([
    ['Monday', '2026-11-22T16:00:00Z', '2026-W48'],
    ['Wednesday 23:59', '2026-11-25T15:59:59Z', '2026-W48'],
    ['Thursday 00:00', '2026-11-25T16:00:00Z', '2026-W49'],
    ['Sunday 23:59', '2026-11-29T15:59:59Z', '2026-W49'],
  ])('plays on Wednesday: %s (Taipei) → %s', (_, iso, expected) => {
    expect(
      PlaySchedule.weekly(3).sessionWeekFor(new Date(iso)).toString(),
    ).toBe(expected);
  });

  it.each([
    // 2026 年有 53 週：12/28（一）～ 2027/1/3（日）是 2026-W53
    ['Wed 2026-12-30 23:59 (W53)', '2026-12-30T15:59:59Z', '2026-W53'],
    ['Thu 2026-12-31 00:00 (W53)', '2026-12-30T16:00:00Z', '2027-W01'],
    ['Sun 2027-01-03 23:59 (W53)', '2027-01-03T15:59:59Z', '2027-W01'],
    // 2025 年只有 52 週：12/22（一）～ 12/28（日）是 2025-W52
    ['Thu 2025-12-25 00:00 (W52)', '2025-12-24T16:00:00Z', '2026-W01'],
  ])(
    'plays on Wednesday across year end: %s (Taipei) → %s',
    (_, iso, expected) => {
      expect(
        PlaySchedule.weekly(3).sessionWeekFor(new Date(iso)).toString(),
      ).toBe(expected);
    },
  );

  // 證明 sessionWeekFor 真的用到 playWeekDay（不是寫死週三），並測兩端的邊界
  it.each([
    // 週六打球：週六當天本週，週日起下週
    [6, 'Saturday 23:59', '2026-11-28T15:59:59Z', '2026-W48'],
    [6, 'Sunday 00:00', '2026-11-28T16:00:00Z', '2026-W49'],
    // 週日打球：沒有任何一天 > 7，整週都是本週
    [7, 'Monday 00:00', '2026-11-22T16:00:00Z', '2026-W48'],
    [7, 'Sunday 23:59', '2026-11-29T15:59:59Z', '2026-W48'],
    // 週一打球：週一當天本週，週二起下週
    [1, 'Monday 23:59', '2026-11-23T15:59:59Z', '2026-W48'],
    [1, 'Tuesday 00:00', '2026-11-23T16:00:00Z', '2026-W49'],
  ])('plays on day %i: %s (Taipei) → %s', (playDay, _, iso, expected) => {
    expect(
      PlaySchedule.weekly(playDay).sessionWeekFor(new Date(iso)).toString(),
    ).toBe(expected);
  });

  it.each([
    [3, '2026-W48', '2026-11-25'],
    [6, '2026-W48', '2026-11-28'],
    [3, '2026-W53', '2026-12-30'],
  ])('plays on day %i: play date of %s is %s', (playDay, week, expected) => {
    expect(PlaySchedule.weekly(playDay).playDateOf(WeekOf.parse(week))).toBe(
      expected,
    );
  });

  it('play date of the session week is never before now (Taipei)', () => {
    // 台北週四 00:00 → 下週三
    const schedule = PlaySchedule.weekly(3);
    const now = new Date('2026-11-25T16:00:00Z');
    expect(schedule.playDateOf(schedule.sessionWeekFor(now))).toBe(
      '2026-12-02',
    );
  });

  it('PLAY_SCHEDULE set to 3 by now', () => {
    expect(PLAY_SCHEDULE.playWeekDay).toBe(3);
  });

  describe('playWeekOn', () => {
    const schedule = PlaySchedule.weekly(3);

    it('returns the week of a play day', () => {
      expect(schedule.playWeekOn('2026-11-25')?.toString()).toBe('2026-W48');
      expect(schedule.playWeekOn('2026-12-30')?.toString()).toBe('2026-W53');
    });

    it('returns null when the date is not a play day', () => {
      expect(schedule.playWeekOn('2026-11-24')).toBeNull();
      expect(schedule.playWeekOn('2026-11-26')).toBeNull();
      expect(schedule.playWeekOn('2026-11-29')).toBeNull();
    });

    it('is the inverse of playDateOf', () => {
      const week = schedule.playWeekOn('2027-01-06')!;

      expect(schedule.playDateOf(week)).toBe('2027-01-06');
    });

    it('follows the weekday of the schedule', () => {
      expect(PlaySchedule.weekly(7).playWeekOn('2026-11-29')?.toString()).toBe(
        '2026-W48',
      );
    });

    it('throws for an invalid date', () => {
      expect(() => schedule.playWeekOn('not-a-date')).toThrow('Invalid date');
    });
  });
});

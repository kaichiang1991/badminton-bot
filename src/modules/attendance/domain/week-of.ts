import { ValueObject } from '../../../shared/domain/index.js';
import { isoWeekdayOfUtc, toTaipeiFields } from './taipei-time.js';

type WeekOfProps = { year: number; week: number };

const DAY_MS = 24 * 60 * 60 * 1000;
const WEEK_PATTERN = /^(\d{4})-W(\d{2})$/;

/**
 * 場次所屬的週：ISO 週，台北時間、週一開始，例如 `2026-W48`。
 *
 * ISO 週的規則：一週從週一開始，該週的週四落在哪一年，這週就屬於哪一年。
 * 所以 12 月底的幾天可能屬於下一年的 W01，1 月初的幾天可能屬於上一年的 W52 / W53。
 */
export class WeekOf extends ValueObject<WeekOfProps> {
  private constructor(props: WeekOfProps) {
    super(props);
  }

  /** 某個時間點（以台北時間來看）所在的週。 */
  static containing(now: Date): WeekOf {
    return new WeekOf(WeekOf.isoWeekOf(toTaipeiFields(now).getTime()));
  }

  static parse(value: string): WeekOf {
    const matched = WEEK_PATTERN.exec(value);
    if (!matched) {
      throw new Error(`Invalid week: ${value}`);
    }
    const year = Number(matched[1]);
    const week = Number(matched[2]);
    if (week < 1 || week > WeekOf.weeksInYear(year)) {
      throw new Error(`Invalid week: ${value}`);
    }
    return new WeekOf({ year, week });
  }

  get year(): number {
    return this.props.year;
  }

  get week(): number {
    return this.props.week;
  }

  next(): WeekOf {
    return this.props.week < WeekOf.weeksInYear(this.props.year)
      ? new WeekOf({ year: this.props.year, week: this.props.week + 1 })
      : new WeekOf({ year: this.props.year + 1, week: 1 });
  }

  /** 比較兩週的先後：this 較早回負數，同一週回 0，較晚回正數。 */
  compareTo(other: WeekOf): number {
    return this.props.year !== other.props.year
      ? this.props.year - other.props.year
      : this.props.week - other.props.week;
  }

  isBefore(other: WeekOf): boolean {
    return this.compareTo(other) < 0;
  }

  /**
   * 這一週的某個星期幾是哪一天，回傳台北的日期 `YYYY-MM-DD`。
   * isoWeekday：週一 = 1 … 週日 = 7。
   *
   * 1/4 一定落在當年的 W01，所以從 1/4 往回推到週一，就是 W01 的第一天。
   */
  dateOf(isoWeekday: number): string {
    if (!Number.isInteger(isoWeekday) || isoWeekday < 1 || isoWeekday > 7) {
      throw new Error(`WeekDay "${isoWeekday}" must be between 1 and 7.`);
    }
    const jan4 = new Date(Date.UTC(this.props.year, 0, 4));
    const firstMonday = jan4.getTime() - (isoWeekdayOfUtc(jan4) - 1) * DAY_MS;
    const daysFromFirstMonday = (this.props.week - 1) * 7 + (isoWeekday - 1);
    return new Date(firstMonday + daysFromFirstMonday * DAY_MS)
      .toISOString()
      .slice(0, 10);
  }

  toString(): string {
    return `${this.props.year}-W${String(this.props.week).padStart(2, '0')}`;
  }

  /**
   * 以 UTC 欄位計算 ISO 週。傳進來的時間已經加上台北的位移，
   * 所以這裡的 UTC 日期就是台北的日期。
   */
  private static isoWeekOf(epochMs: number): WeekOfProps {
    const date = new Date(epochMs);
    const midnight = Date.UTC(
      date.getUTCFullYear(),
      date.getUTCMonth(),
      date.getUTCDate(),
    );
    // 週一 = 0 … 週日 = 6，方便算回同一週的週四
    const dayOfWeek = isoWeekdayOfUtc(date) - 1;
    // 同一週的週四決定這週屬於哪一年
    const thursday = new Date(midnight + (3 - dayOfWeek) * DAY_MS);
    const year = thursday.getUTCFullYear();
    const dayOfYear = (thursday.getTime() - Date.UTC(year, 0, 1)) / DAY_MS;
    return { year, week: Math.floor(dayOfYear / 7) + 1 };
  }

  /** 12/28 一定落在當年最後一週，所以它的週數就是當年的週數（52 或 53）。 */
  private static weeksInYear(year: number): number {
    return WeekOf.isoWeekOf(Date.UTC(year, 11, 28)).week;
  }
}

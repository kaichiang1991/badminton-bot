import { ValueObject } from '../../../shared/domain/index.js';

/** 台灣沒有日光節約時間，固定 UTC+8。 */
const TAIPEI_OFFSET_MS = 8 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;
const FORMAT = /^(\d{4})-W(\d{2})$/;

/**
 * 值物件：ISO 週（週一開始），以台北時間計算，例如 2026-W48。
 * 「一週一場」所以 Session 用 WeekOf 當識別的一部分。
 */
export class WeekOf extends ValueObject<{ year: number; week: number }> {
  private constructor(year: number, week: number) {
    super({ year, week });
  }

  static of(year: number, week: number): WeekOf {
    if (!Number.isInteger(year) || !Number.isInteger(week)) {
      throw new Error('WeekOf 的年和週必須是整數');
    }
    if (week < 1 || week > weeksInYear(year)) {
      throw new Error(`${year} 年沒有第 ${week} 週`);
    }
    return new WeekOf(year, week);
  }

  /** 解析 "2026-W48"。 */
  static parse(value: string): WeekOf {
    const match = FORMAT.exec(value?.trim() ?? '');
    if (!match) throw new Error(`WeekOf 格式錯誤：${value}`);
    return WeekOf.of(Number(match[1]), Number(match[2]));
  }

  /** 某個時間點（以台北時間）落在哪一週。 */
  static containing(instant: Date): WeekOf {
    const taipei = new Date(instant.getTime() + TAIPEI_OFFSET_MS);
    const { year, week } = isoWeek(
      taipei.getUTCFullYear(),
      taipei.getUTCMonth(),
      taipei.getUTCDate(),
    );
    return new WeekOf(year, week);
  }

  get year(): number {
    return this.props.year;
  }

  get week(): number {
    return this.props.week;
  }

  get value(): string {
    return `${this.props.year}-W${String(this.props.week).padStart(2, '0')}`;
  }
}

/** ISO 8601：該週的週四落在哪一年，就算哪一年的週。 */
function isoWeek(
  year: number,
  month: number,
  day: number,
): { year: number; week: number } {
  const date = new Date(Date.UTC(year, month, day));
  const weekday = date.getUTCDay() || 7; // 週日 = 7
  date.setUTCDate(date.getUTCDate() + 4 - weekday); // 移到同週週四
  const isoYear = date.getUTCFullYear();
  const yearStart = Date.UTC(isoYear, 0, 1);
  const week = Math.ceil(((date.getTime() - yearStart) / DAY_MS + 1) / 7);
  return { year: isoYear, week };
}

/** 12/28 一定落在該年最後一個 ISO 週。 */
function weeksInYear(year: number): number {
  return isoWeek(year, 11, 28).week;
}

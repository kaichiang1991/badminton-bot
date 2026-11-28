const TAIPEI_OFFSET_MS = 8 * 60 * 60 * 1000;

/**
 * 回傳一個 Date，它的 UTC 欄位（getUTCFullYear / getUTCDate / getUTCDay …）就是台北時間的欄位。
 * 台北是 UTC+8 且沒有夏令時間，所以直接加 8 小時，不需要時間套件。
 * 回傳值只用來讀 UTC 欄位，不代表真正的時間點。
 */
export function toTaipeiFields(date: Date): Date {
  if (Number.isNaN(date.getTime())) {
    throw new Error('Invalid date');
  }
  return new Date(date.getTime() + TAIPEI_OFFSET_MS);
}

/** 以 UTC 欄位讀 ISO 星期：週一 = 1 … 週日 = 7。 */
export function isoWeekdayOfUtc(date: Date): number {
  const day = date.getUTCDay(); // 週日 = 0
  return day === 0 ? 7 : day;
}

/** 某個時間點在台北是 ISO 星期幾：週一 = 1 … 週日 = 7。 */
export function taipeiIsoWeekday(date: Date): number {
  return isoWeekdayOfUtc(toTaipeiFields(date));
}

/** 台北日期（YYYY-MM-DD）當天 00:00 的時間點 */
export function startOfTaipeiDay(date: string): Date {
  const instant = new Date(`${date}T00:00:00+08:00`);
  if (Number.isNaN(instant.getTime())) {
    throw new Error('Invalid date');
  }
  return instant;
}

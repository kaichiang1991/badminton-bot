import { Season } from '../season.js';
import { WeekOf } from '../week-of.js';

export abstract class SeasonRepository {
  /**
   * 目前這一季：`lastWeek` 不早於 `currentWeek` 的那一季（包含還沒開始的）。
   * 同一群組同時只有一季，所以最多一個；沒有回 `null`。
   *
   * `lastWeek` 是推算的、不存在 DB：Postgres 實作撈出該群組的所有季，再在程式裡用
   * `season.lastWeek` 過濾（一個群組的季數很少），不另存 `last_week` 欄位。
   */
  abstract findCurrent(
    groupId: string,
    currentWeek: WeekOf,
  ): Promise<Season | null>;

  abstract save(season: Season): Promise<void>;
}

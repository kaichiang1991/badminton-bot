/**
 * `/pause`（目前場次那週）或 `/pause 2026/12/30`（指定的打球日）。
 * 只帶資料，不放邏輯。
 */
export class PauseSessionInput {
  private constructor(
    readonly groupId: string,
    /** 指定的日期（台北日期 `YYYY-MM-DD`）；`null` 代表目前場次那週 */
    readonly date: string | null,
    readonly now: Date,
  ) {}

  /** 暫停目前場次那週 */
  static current(p: { groupId: string; now: Date }): PauseSessionInput {
    return new PauseSessionInput(p.groupId, null, p.now);
  }

  /** 暫停指定的打球日 */
  static onDate(p: {
    groupId: string;
    date: string;
    now: Date;
  }): PauseSessionInput {
    return new PauseSessionInput(p.groupId, p.date, p.now);
  }
}

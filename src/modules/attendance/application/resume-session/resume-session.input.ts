/**
 * `/resume`（目前場次那週）或 `/resume 2026/12/30`（指定的打球日）。
 * 形狀跟 `PauseSessionInput` 一樣。只帶資料，不放邏輯。
 */
export class ResumeSessionInput {
  private constructor(
    readonly groupId: string,
    /** 指定的日期（台北日期 `YYYY-MM-DD`）；`null` 代表目前場次那週 */
    readonly date: string | null,
    readonly now: Date,
  ) {}

  /** 恢復目前場次那週 */
  static current(p: { groupId: string; now: Date }): ResumeSessionInput {
    return new ResumeSessionInput(p.groupId, null, p.now);
  }

  /** 恢復指定的打球日 */
  static onDate(p: {
    groupId: string;
    date: string;
    now: Date;
  }): ResumeSessionInput {
    return new ResumeSessionInput(p.groupId, p.date, p.now);
  }
}

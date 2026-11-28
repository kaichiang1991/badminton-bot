/** `firstDate` 是第一場的打球日（`YYYY-MM-DD`） */
export type SeasonOpeningOutcome =
  | { status: 'opened'; firstDate: string; count: number }
  | { status: 'season-exists' };

/** 季租管理（`/season`，之後還有 `/add`、`/pause`、`/resume`、`/detail`） */
export abstract class SeasonManager {
  abstract openSeason(p: {
    groupId: string;
    /** 指令裡的起始日（`YYYY-MM-DD`），不一定是打球日 */
    startDate: string;
    count: number;
    now: Date;
  }): Promise<SeasonOpeningOutcome>;
}

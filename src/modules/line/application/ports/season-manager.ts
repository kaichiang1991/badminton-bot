/** `firstDate` 是第一場的打球日（`YYYY-MM-DD`） */
export type SeasonOpeningOutcome =
  | { status: 'opened'; firstDate: string; count: number }
  | { status: 'season-exists' };

/**
 * `added` / `alreadyMembers` 都是顯示名稱。
 * - `added`：這次加入季租的人
 * - `alreadyMembers`：原本就是成員，略過
 * - `no-season`：群組目前沒有季租（還沒 `/season` 或已經結束）
 */
export type SeasonMembersAddingOutcome =
  | { status: 'added'; added: string[]; alreadyMembers: string[] }
  | { status: 'no-season' };

/** 季租管理（`/season`、`/add`，之後還有 `/pause`、`/resume`、`/detail`） */
export abstract class SeasonManager {
  abstract openSeason(p: {
    groupId: string;
    /** 指令裡的起始日（`YYYY-MM-DD`），不一定是打球日 */
    startDate: string;
    count: number;
    now: Date;
  }): Promise<SeasonOpeningOutcome>;

  /**
   * 把人加入目前這一季。`displayName` 只在這個人還沒有 Player 時用來建立，
   * 由呼叫端先查好（LINE profile）；查不到名字的人不要傳進來。
   */
  abstract addMembers(p: {
    groupId: string;
    members: { lineUserId: string; displayName: string }[];
    now: Date;
  }): Promise<SeasonMembersAddingOutcome>;
}

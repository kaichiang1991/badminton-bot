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

/**
 * `/pause` 的結果。日期都是 `YYYY-MM-DD`。
 * - `paused`：`playDate` 是被暫停的那一場，`lastDate` 是順延後季的最後一場
 * - `no-season`：群組目前沒有季租
 * - `not-a-play-day`：指定的日期不是打球日，`date` 是指令給的日期
 * - `already-paused` / `outside-season` / `already-played`：那一場不能暫停的原因
 */
export type SeasonPausingOutcome =
  | { status: 'paused'; playDate: string; lastDate: string }
  | { status: 'no-season' }
  | { status: 'not-a-play-day'; date: string }
  | {
      status: 'already-paused' | 'outside-season' | 'already-played';
      playDate: string;
    };

/**
 * `/resume` 的結果。日期都是 `YYYY-MM-DD`。
 * - `resumed`：`playDate` 是恢復的那一場，`lastDate` 是往前移之後季的最後一場
 * - `no-season`、`not-a-play-day`：同 `/pause`
 * - `not-paused`：那一場沒有被暫停；`already-played`：那一週已經過了
 */
export type SeasonResumingOutcome =
  | { status: 'resumed'; playDate: string; lastDate: string }
  | { status: 'no-season' }
  | { status: 'not-a-play-day'; date: string }
  | { status: 'not-paused' | 'already-played'; playDate: string };

/**
 * `/detail` 的結果。日期都是 `YYYY-MM-DD`。
 * - `found`：`startDate` ～ `lastDate` 是第一場到推算的最後一場；`pausedDates` 依日期排序；
 *   `remainingCount` 是還沒打的次數；`members` 是季租成員的名字，依加入順序
 * - `no-season`：群組目前沒有季租（還沒 `/season` 或已經結束）
 */
export type GetSeasonDetailOutcome =
  | {
      status: 'found';
      startDate: string;
      lastDate: string;
      pausedDates: string[];
      remainingCount: number;
      members: string[];
    }
  | { status: 'no-season' };

/** 季租管理（`/season`、`/add`、`/pause`、`/resume`、`/detail`） */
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

  /** 整團暫停某一週。`date` 是 `null` 代表目前場次那週，否則是指定的日期（`YYYY-MM-DD`） */
  abstract pauseSession(p: {
    groupId: string;
    date: string | null;
    now: Date;
  }): Promise<SeasonPausingOutcome>;

  /** 取消某一週的暫停。`date` 的意思同 `pauseSession` */
  abstract resumeSession(p: {
    groupId: string;
    date: string | null;
    now: Date;
  }): Promise<SeasonResumingOutcome>;

  abstract showSeasonDetail(p: {
    groupId: string;
    now: Date;
  }): Promise<GetSeasonDetailOutcome>;
}

/**
 * 用 `status` 分辨的 union，跟其他 use case 的結果一致。日期都是台北日期 `YYYY-MM-DD`。
 */
export type ResumeSessionResult =
  | {
      status: 'resumed';
      /** 恢復的那一場的打球日 */
      playDate: string;
      /** 恢復後季的最後一場（那週重新算次數，最後一場往前移一週） */
      lastDate: string;
    }
  /** 群組目前沒有季租 */
  | { status: 'no-season' }
  /** 指定的日期不是打球日（不是週三）；`date` 是指令給的日期 */
  | { status: 'not-a-play-day'; date: string }
  /** 那一場沒有被暫停 */
  | { status: 'not-paused'; playDate: string }
  /** 那一週已經過了，恢復也打不到 */
  | { status: 'already-played'; playDate: string };

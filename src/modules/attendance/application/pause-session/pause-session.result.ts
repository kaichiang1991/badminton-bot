/**
 * 用 `status` 分辨的 union，跟其他 use case 的結果一致。日期都是台北日期 `YYYY-MM-DD`。
 */
export type PauseSessionResult =
  | {
      status: 'paused';
      /** 被暫停的那一場的打球日 */
      playDate: string;
      /** 暫停後季的最後一場（暫停的週不算次數，最後一場往後延一週） */
      lastDate: string;
    }
  /** 群組目前沒有季租：季外不能暫停 */
  | { status: 'no-season' }
  /** 指定的日期不是打球日（不是週三）；`date` 是指令給的日期 */
  | { status: 'not-a-play-day'; date: string }
  /** 那一場已經暫停了 */
  | { status: 'already-paused'; playDate: string }
  /** 那一場不在這一季的期間內（季還沒開始，或在最後一場之後） */
  | { status: 'outside-season'; playDate: string }
  /** 那一場已經打過了 */
  | { status: 'already-played'; playDate: string };

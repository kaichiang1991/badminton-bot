/** 用 `status` 分辨的 union，跟 register / cancel 的結果一致 */
export type OpenSeasonResult =
  | {
      status: 'opened';
      /** 第一場的打球日（台北日期 `YYYY-MM-DD`） */
      firstDate: string;
      count: number;
    }
  | {
      /** 這個群組已經有目前這一季（進行中或還沒開始） */
      status: 'season-exists';
    };

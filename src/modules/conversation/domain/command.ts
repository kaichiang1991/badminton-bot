/**
 * 日常指令：直接打在聊天裡的 `+1`、`-1`、`ping`。
 * `name` 有值代表代報（幫別人報名 / 取消），沒有就是本人。
 */
export type PlainCommand =
  | { type: 'register'; name?: string }
  | { type: 'cancel'; name?: string }
  | { type: 'ping' };

/** 斜線指令的名字（`/season` 的 `season`） */
export type SlashCommandName = 'season' | 'add' | 'pause' | 'resume' | 'detail';

/**
 * 斜線指令：`/` 開頭的管理指令。
 * 認得名字但參數不對時是 `invalid-usage`，`command` 指出是哪個指令（回覆用法提示用）。
 */
export type SlashCommand =
  /** `startDate` 是 `YYYY-MM-DD`，`count` 是 ≥ 1 的整數 */
  | { type: 'open-season'; startDate: string; count: number }
  /** `/add @A @B`：被 mention 的人的 LINE userId，至少一個、不重複 */
  | { type: 'add-season-members'; mentionedUserIds: string[] }
  /** `/pause`（沒有 `date`：目前場次那週）或 `/pause 2026/12/30`（`date` 是 `YYYY-MM-DD`） */
  | { type: 'pause'; date?: string }
  /** `/resume` / `/resume 2026/12/30`：參數跟 `/pause` 一樣 */
  | { type: 'resume'; date?: string }
  | { type: 'show-season' }
  | { type: 'invalid-usage'; command: SlashCommandName };

export type Command = PlainCommand | SlashCommand;

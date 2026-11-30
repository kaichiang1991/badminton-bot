/**
 * line 自己的指令型別：HandleIncomingMessageUseCase 依它決定要做什麼。
 * 不直接用 conversation 的 CommandDto，line/application 不 import 其他 context；
 * 轉換在 infrastructure 的 adapter（ConversationMessageInterpreter）做。
 */
export type LineCommand =
  | { type: 'register'; name?: string }
  | { type: 'cancel'; name?: string }
  | { type: 'ping' }
  /** `/season`：`startDate` 是 `YYYY-MM-DD`，`count` 是 1～30 的整數 */
  | { type: 'open-season'; startDate: string; count: number }
  | { type: 'add-season-members'; mentionedUserIds: string[] }
  /** `/pause`：沒有 `date` 是目前場次那週；有的話是 `YYYY-MM-DD` */
  | { type: 'pause'; date?: string }
  /** `/resume`：參數跟 `/pause` 一樣 */
  | { type: 'resume'; date?: string }
  | { type: 'show-season' }
  /** 斜線指令的參數不對，`command` 是哪一個指令（回覆它的用法） */
  | {
      type: 'invalid-usage';
      command: 'season' | 'add' | 'pause' | 'resume' | 'detail';
    };

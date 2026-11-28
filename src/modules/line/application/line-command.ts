/**
 * line 自己的指令型別：HandleIncomingMessageUseCase 依它決定要做什麼。
 * 不直接用 conversation 的 CommandDto，line/application 不 import 其他 context；
 * 轉換在 infrastructure 的 adapter（ConversationMessageInterpreter）做。
 */
export type LineCommand =
  | { type: 'register'; name?: string }
  | { type: 'cancel'; name?: string }
  | { type: 'ping' }
  /** 斜線指令的參數不對，`command` 是哪一個指令（回覆它的用法） */
  | { type: 'invalid-usage'; command: 'season' };

/**
 * line 自己的指令型別：HandleIncomingMessageUseCase 依它決定要做什麼。
 * 不直接用 conversation 的 CommandDto，line/application 不 import 其他 context；
 * 轉換在 infrastructure 的 adapter（ConversationMessageInterpreter）做。
 */
export type LineCommand =
  | { type: 'register'; guestName?: string }
  | { type: 'cancel'; guestName?: string }
  | { type: 'ping' };

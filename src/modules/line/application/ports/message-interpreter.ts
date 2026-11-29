import type { LineCommand } from '../line-command.js';

/**
 * 把群組文字訊息解讀成指令的 port。實作在 infrastructure（ConversationMessageInterpreter），
 * 背後交給 conversation context。不是指令就回 null。
 * 用 abstract class 而非 interface：interface 編譯後消失，abstract class 可以直接當 Nest 的 DI token。
 */
export abstract class MessageInterpreter {
  abstract interpret(
    text: string,
    mentionedUserIds: string[],
  ): LineCommand | null;
}

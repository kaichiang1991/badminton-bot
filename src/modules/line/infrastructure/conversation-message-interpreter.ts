import { Injectable } from '@nestjs/common';
import { ParseCommandInput } from '../../conversation/application/parse-command/parse-command.input.js';
import { ParseCommandUseCase } from '../../conversation/application/parse-command/parse-command.use-case.js';
import type { LineCommand } from '../application/line-command.js';
import { MessageInterpreter } from '../application/ports/message-interpreter.js';

/**
 * CommandDto 和 LineCommand 形狀一樣，直接回傳；不一樣時這裡會編譯失敗，再補轉換。
 * mention 的規則（沒有人被 mention 就是用法錯誤、去重）都在 conversation，這裡不重複判斷。
 */
@Injectable()
export class ConversationMessageInterpreter extends MessageInterpreter {
  constructor(private readonly parseCommand: ParseCommandUseCase) {
    super();
  }

  interpret(text: string, mentionedUserIds: string[]): LineCommand | null {
    return this.parseCommand.execute(
      ParseCommandInput.of(text, mentionedUserIds),
    );
  }
}

import { Injectable } from '@nestjs/common';
import { ParseCommandInput } from '../../conversation/application/parse-command/parse-command.input.js';
import { ParseCommandUseCase } from '../../conversation/application/parse-command/parse-command.use-case.js';
import type { LineCommand } from '../application/line-command.js';
import { MessageInterpreter } from '../application/ports/message-interpreter.js';

@Injectable()
export class ConversationMessageInterpreter extends MessageInterpreter {
  constructor(private readonly parseCommand: ParseCommandUseCase) {
    super();
  }

  interpret(text: string): LineCommand | null {
    const command = this.parseCommand.execute(ParseCommandInput.of(text));

    // TODO: attendance 的 OpenSeasonUseCase 完成後，把 open-season 加進 LineCommand 並接上。
    // 在那之前當成不是指令（不回覆），不要回一個假的成功訊息。
    if (command?.type === 'open-season') {
      return null;
    }

    return command;
  }
}

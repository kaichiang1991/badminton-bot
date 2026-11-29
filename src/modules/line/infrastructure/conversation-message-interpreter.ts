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
    if (command === null) return null;

    // TODO: `/add` 在 line 還沒接上（mention、SeasonManager、回覆），先跟以前一樣當成不認得的指令
    if (command.type === 'add-season-members') return null;
    if (command.type === 'invalid-usage') {
      if (command.command === 'add') return null;
      return { type: 'invalid-usage', command: command.command };
    }

    return command;
  }
}

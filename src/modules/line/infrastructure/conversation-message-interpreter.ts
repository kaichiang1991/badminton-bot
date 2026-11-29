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

  interpret(text: string, mentionedUserIds: string[] = []): LineCommand | null {
    const command = this.parseCommand.execute(
      ParseCommandInput.of(text, mentionedUserIds),
    );
    if (command === null) return null;

    if (command.type === 'add-season-members' && mentionedUserIds.length === 0)
      return { type: 'invalid-usage', command: 'add-season-members' };

    return command;
  }
}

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
    return this.parseCommand.execute(ParseCommandInput.of(text));
  }
}

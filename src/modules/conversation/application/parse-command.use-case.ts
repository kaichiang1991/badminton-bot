import { Command } from '../domain/command.js';
import { CommandDto } from './command.dto.js';
import { ParseCommandInput } from './parse-command.input.js';
import { CommandParser } from '../domain/command-parser.js';

const toDto = (command: Command): CommandDto => {
  return {
    type: command.type,
    guestName: command.guestName,
  };
};

export class ParseCommandUseCase {
  execute(input: ParseCommandInput) {
    const parse = CommandParser.parse(input.text);
    if (!parse) return null;

    return toDto(parse);
  }
}

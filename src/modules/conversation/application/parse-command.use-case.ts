import { Injectable } from '@nestjs/common';
import type { UseCase } from '../../../shared/application/index.js';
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

@Injectable()
export class ParseCommandUseCase implements UseCase<
  ParseCommandInput,
  CommandDto | null
> {
  execute(input: ParseCommandInput): CommandDto | null {
    const parse = CommandParser.parse(input.text);
    if (!parse) return null;

    return toDto(parse);
  }
}

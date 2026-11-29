import { Injectable } from '@nestjs/common';
import type { UseCase } from '../../../../shared/application/index.js';
import { CommandParser } from '../../domain/command-parser.js';
import type { CommandDto } from '../command.dto.js';
import type { ParseCommandInput } from './parse-command.input.js';

@Injectable()
export class ParseCommandUseCase implements UseCase<
  ParseCommandInput,
  CommandDto | null
> {
  execute(input: ParseCommandInput): CommandDto | null {
    return CommandParser.parse(input.text, input.mentionedUserIds);
  }
}

import { ParseCommandInput } from './parse-command.input.js';
import { CommandParser } from '../domain/command-parser.js';
import { Command } from '../domain/command.js';
import { CommandDto } from './command.dto.js';

const toDto = (command: Command): CommandDto => {
  return {
    type: command.type,
    guestName: command.guestName,
  };
};

class ParseCommandUseCase {
  execute(input: ParseCommandInput) {
    const parse = CommandParser.parse(input.text);
    if (!parse) return null;

    return toDto(parse);
  }
}

const input = (text: string) => ParseCommandInput.of(text);

describe('ParseCommandUseCase', () => {
  const useCase = new ParseCommandUseCase();

  it('maps register command with guestName to dto', () => {
    expect(useCase.execute(input('+1 Kai'))).toStrictEqual({
      type: 'register',
      guestName: 'Kai',
    });
  });

  it('maps cancel command without guestName to dto', () => {
    expect(useCase.execute(input('-1'))).toStrictEqual({
      type: 'cancel',
      guestName: undefined,
    });
  });

  it('returns null when text is not a command', () => {
    expect(useCase.execute(input('hello'))).toBeNull();
  });
});

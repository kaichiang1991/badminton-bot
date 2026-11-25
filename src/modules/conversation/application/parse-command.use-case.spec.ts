import { ParseCommandInput } from './parse-command.input.js';
import { ParseCommandUseCase } from './parse-command.use-case.js';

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

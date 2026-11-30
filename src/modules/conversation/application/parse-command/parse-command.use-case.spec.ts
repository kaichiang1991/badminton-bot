import { ParseCommandInput } from './parse-command.input.js';
import { ParseCommandUseCase } from './parse-command.use-case.js';

const input = (text: string) => ParseCommandInput.of(text);

describe('ParseCommandUseCase', () => {
  const useCase = new ParseCommandUseCase();

  it('maps register command with name to dto', () => {
    expect(useCase.execute(input('+1 Kai'))).toStrictEqual({
      type: 'register',
      name: 'Kai',
    });
  });

  it('maps cancel command without name to dto', () => {
    expect(useCase.execute(input('-1'))).toStrictEqual({ type: 'cancel' });
  });

  it('maps a slash command to dto', () => {
    expect(useCase.execute(input('/season 2026/12/2 12'))).toStrictEqual({
      type: 'open-season',
      startDate: '2026-12-02',
      count: 12,
    });
  });

  it('maps invalid usage of a slash command to dto', () => {
    expect(useCase.execute(input('/season'))).toStrictEqual({
      type: 'invalid-usage',
      command: 'season',
    });
  });

  it('maps `/add` with mentioned users to dto', () => {
    expect(
      useCase.execute(ParseCommandInput.of('/add @Kai @Amy', ['U1', 'U2'])),
    ).toStrictEqual({
      type: 'add-season-members',
      mentionedUserIds: ['U1', 'U2'],
    });
  });

  it('maps `/add` without mentioned users to invalid usage', () => {
    expect(useCase.execute(input('/add'))).toStrictEqual({
      type: 'invalid-usage',
      command: 'add',
    });
  });

  it('maps `/pause` without a date to dto', () => {
    expect(useCase.execute(input('/pause'))).toStrictEqual({ type: 'pause' });
  });

  it('maps `/pause` with a date to dto', () => {
    expect(useCase.execute(input('/pause 2026/12/30'))).toStrictEqual({
      type: 'pause',
      date: '2026-12-30',
    });
  });

  it('maps invalid usage of `/pause` to dto', () => {
    expect(useCase.execute(input('/pause abc'))).toStrictEqual({
      type: 'invalid-usage',
      command: 'pause',
    });
  });

  it('maps `/resume` with and without a date to dto', () => {
    expect(useCase.execute(input('/resume'))).toStrictEqual({ type: 'resume' });
    expect(useCase.execute(input('/resume 2026/12/30'))).toStrictEqual({
      type: 'resume',
      date: '2026-12-30',
    });
  });

  it('maps invalid usage of `/resume` to dto', () => {
    expect(useCase.execute(input('/resume abc'))).toStrictEqual({
      type: 'invalid-usage',
      command: 'resume',
    });
  });

  it('maps `/detail` to dto', () => {
    expect(useCase.execute(input('/detail'))).toStrictEqual({
      type: 'show-season',
    });
  });

  it('maps invalid usage of `/detail` to dto', () => {
    expect(useCase.execute(input('/detail abc'))).toStrictEqual({
      type: 'invalid-usage',
      command: 'detail',
    });
  });

  it('returns null when text is not a command', () => {
    expect(useCase.execute(input('hello'))).toBeNull();
  });
});

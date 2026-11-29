import { ParseCommandUseCase } from '../../conversation/application/parse-command/parse-command.use-case.js';
import { ConversationMessageInterpreter } from './conversation-message-interpreter.js';

describe('ConversationMessageInterpreter', () => {
  const interpreter = new ConversationMessageInterpreter(
    new ParseCommandUseCase(),
  );

  it('maps register with name', () => {
    expect(interpreter.interpret('+1 Kai', [])).toStrictEqual({
      type: 'register',
      name: 'Kai',
    });
  });

  it('omits name when there is none', () => {
    expect(interpreter.interpret('-1', [])).toStrictEqual({ type: 'cancel' });
  });

  it('maps invalid usage of a slash command', () => {
    expect(interpreter.interpret('/season abc', [])).toStrictEqual({
      type: 'invalid-usage',
      command: 'season',
    });
  });

  it('maps open-season', () => {
    expect(interpreter.interpret('/season 2026/12/2 12', [])).toStrictEqual({
      type: 'open-season',
      startDate: '2026-12-02',
      count: 12,
    });
  });

  it('maps add-season-members', () => {
    expect(interpreter.interpret('/add @Kai @Amy', ['U1', 'U2'])).toStrictEqual(
      {
        type: 'add-season-members',
        mentionedUserIds: ['U1', 'U2'],
      },
    );
  });

  it('maps invalid usage of `/add` when nobody is mentioned', () => {
    expect(interpreter.interpret('/add @Kai', [])).toStrictEqual({
      type: 'invalid-usage',
      command: 'add',
    });
  });

  it('maps pause with and without a date', () => {
    expect(interpreter.interpret('/pause', [])).toStrictEqual({
      type: 'pause',
    });
    expect(interpreter.interpret('/pause 2026/12/30', [])).toStrictEqual({
      type: 'pause',
      date: '2026-12-30',
    });
  });

  it('maps invalid usage of `/pause`', () => {
    expect(interpreter.interpret('/pause abc', [])).toStrictEqual({
      type: 'invalid-usage',
      command: 'pause',
    });
  });

  it('maps resume with and without a date', () => {
    expect(interpreter.interpret('/resume', [])).toStrictEqual({
      type: 'resume',
    });
    expect(interpreter.interpret('/resume 2026/12/30', [])).toStrictEqual({
      type: 'resume',
      date: '2026-12-30',
    });
  });

  it('maps invalid usage of `/resume`', () => {
    expect(interpreter.interpret('/resume abc', [])).toStrictEqual({
      type: 'invalid-usage',
      command: 'resume',
    });
  });

  it('returns null when text is not a command', () => {
    expect(interpreter.interpret('hello', [])).toBeNull();
  });
});

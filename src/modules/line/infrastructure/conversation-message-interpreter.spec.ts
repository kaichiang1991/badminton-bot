import { ParseCommandUseCase } from '../../conversation/application/parse-command/parse-command.use-case.js';
import { ConversationMessageInterpreter } from './conversation-message-interpreter.js';

describe('ConversationMessageInterpreter', () => {
  const interpreter = new ConversationMessageInterpreter(
    new ParseCommandUseCase(),
  );

  it('maps register with name', () => {
    expect(interpreter.interpret('+1 Kai')).toStrictEqual({
      type: 'register',
      name: 'Kai',
    });
  });

  it('omits name when there is none', () => {
    expect(interpreter.interpret('-1')).toStrictEqual({ type: 'cancel' });
  });

  it('maps invalid usage of a slash command', () => {
    expect(interpreter.interpret('/season abc')).toStrictEqual({
      type: 'invalid-usage',
      command: 'season',
    });
  });

  it('maps open-season', () => {
    expect(interpreter.interpret('/season 2026/12/2 12')).toStrictEqual({
      type: 'open-season',
      startDate: '2026-12-02',
      count: 12,
    });
  });

  it('returns null when text is not a command', () => {
    expect(interpreter.interpret('hello')).toBeNull();
  });
});

import { ParseCommandUseCase } from '../../conversation/application/parse-command.use-case.js';
import { ConversationMessageInterpreter } from './conversation-message-interpreter.js';

describe('ConversationMessageInterpreter', () => {
  const interpreter = new ConversationMessageInterpreter(
    new ParseCommandUseCase(),
  );

  it('maps register with guestName', () => {
    expect(interpreter.interpret('+1 Kai')).toStrictEqual({
      type: 'register',
      guestName: 'Kai',
    });
  });

  it('omits guestName when there is none', () => {
    expect(interpreter.interpret('-1')).toStrictEqual({ type: 'cancel' });
  });

  it('returns null when text is not a command', () => {
    expect(interpreter.interpret('hello')).toBeNull();
  });
});

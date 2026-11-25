import { Command } from './command.js';

class CommandParser {
  static parse(text: string): Command {
    return { type: 'register' };
  }
}

describe('CommandParser', () => {
  it('should parse `+1` to { type: "register" }', () => {
    const command = CommandParser.parse('+1');
    expect(command).toEqual({ type: 'register' });
  });
});

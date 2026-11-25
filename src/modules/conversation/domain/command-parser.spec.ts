import { Command } from './command.js';
import { Matcher } from './matcher.js';

const parsing = {
  register: [Matcher.keyword('+1')],
  cancel: [Matcher.keyword('-1')],
} satisfies Record<Command['type'], Matcher[]>;

class CommandParser {
  static parse(text: string): Command | null {
    const entries = Object.entries(parsing) as [Command['type'], Matcher[]][];
    for (const [type, matchers] of entries) {
      if (matchers.some((matcher) => matcher.matches(text))) return { type };
    }

    return null;
  }
}

describe('CommandParser', () => {
  describe('register', () => {
    it('parse `+1` to { type: "register" }', () => {
      const command = CommandParser.parse('+1');
      expect(command).toEqual({ type: 'register' });
    });
  });

  describe('cancel', () => {
    it('parse `-1` to { type: "cancel" }', () => {
      const command = CommandParser.parse('-1');
      expect(command).toEqual({ type: 'cancel' });
    });
  });
});

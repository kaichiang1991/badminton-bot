import { Command } from './command.js';
import { Matcher } from './matcher.js';

const parsing = {
  register: [
    // +1 / +1 guestName
    Matcher.regex(/^[+＋]1(?:\s+(?<guestName>.+))?$/u),
    // guestName +1
    Matcher.regex(/^(?<guestName>\S+?)\s*[+＋]1$/u),
  ],
  cancel: [
    // -1 / -1 guestName
    Matcher.regex(/^[-－]1(?:\s+(?<guestName>.+))?$/u),
    // guestName -1
    Matcher.regex(/^(?<guestName>\S+?)\s*[-－]1$/u),
  ],
} satisfies Record<Command['type'], Matcher[]>;

class CommandParser {
  static parse(text: string): Command | null {
    const entries = Object.entries(parsing) as [Command['type'], Matcher[]][];
    for (const [type, matchers] of entries) {
      for (const matcher of matchers) {
        const groups = matcher.match(text);
        if (!groups) continue;

        const guestName = groups.guestName?.trim();
        return guestName ? { type, guestName } : { type };
      }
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

    it('parse with guestName', () => {
      const command = CommandParser.parse('+1 Kai');
      expect(command).toEqual({ type: 'register', guestName: 'Kai' });
    });

    it('returns null when no space between sign and guestName', () => {
      expect(CommandParser.parse('+1Kai')).toBeNull();
      expect(CommandParser.parse('+10')).toBeNull();
    });

    it('parse with guestName before sign', () => {
      const command = CommandParser.parse('Kai +1');
      expect(command).toEqual({ type: 'register', guestName: 'Kai' });
    });

    it('trims whitespace around message and guestName', () => {
      expect(CommandParser.parse('  +1  ')).toEqual({ type: 'register' });
      expect(CommandParser.parse('  +1   Kai  ')).toEqual({
        type: 'register',
        guestName: 'Kai',
      });
      expect(CommandParser.parse('  Kai   +1  ')).toEqual({
        type: 'register',
        guestName: 'Kai',
      });

      expect(CommandParser.parse('Kai+1')).toEqual({
        type: 'register',
        guestName: 'Kai',
      });
    });
  });

  describe('cancel', () => {
    it('parse `-1` to { type: "cancel" }', () => {
      const command = CommandParser.parse('-1');
      expect(command).toEqual({ type: 'cancel' });
    });

    it('parse with guestName', () => {
      expect(CommandParser.parse('-1 Kai')).toEqual({
        type: 'cancel',
        guestName: 'Kai',
      });
    });

    it('returns null when no space between sign and guestName', () => {
      expect(CommandParser.parse('-1Kai')).toBeNull();
      expect(CommandParser.parse('-10')).toBeNull();
    });

    it('parse with guestName before sign', () => {
      expect(CommandParser.parse('Kai -1')).toEqual({
        type: 'cancel',
        guestName: 'Kai',
      });
      expect(CommandParser.parse('Kai-1')).toEqual({
        type: 'cancel',
        guestName: 'Kai',
      });
    });
  });
});

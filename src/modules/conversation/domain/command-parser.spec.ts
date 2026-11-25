import { Command } from './command.js';
import { Matcher } from './matcher.js';

const parsing = {
  register: [
    // +1 / +1 guestName（符號、數字都接受半形與全形）
    Matcher.regex(/^[+＋][1１](?:\s+(?<guestName>.+))?$/u),
    // guestName +1
    Matcher.regex(/^(?<guestName>\S+?)\s*[+＋][1１]$/u),
  ],
  cancel: [
    // -1 / -1 guestName
    Matcher.regex(/^[-－][1１](?:\s+(?<guestName>.+))?$/u),
    // guestName -1
    Matcher.regex(/^(?<guestName>\S+?)\s*[-－][1１]$/u),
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

    it('accepts full-width plus sign', () => {
      expect(CommandParser.parse('＋1')).toEqual({ type: 'register' });
      expect(CommandParser.parse('＋1 Kai')).toEqual({
        type: 'register',
        guestName: 'Kai',
      });
      expect(CommandParser.parse('Kai ＋1')).toEqual({
        type: 'register',
        guestName: 'Kai',
      });
      expect(CommandParser.parse('Kai＋1')).toEqual({
        type: 'register',
        guestName: 'Kai',
      });
    });

    it('accepts full-width digit one', () => {
      expect(CommandParser.parse('＋１')).toEqual({ type: 'register' });
      expect(CommandParser.parse('+１')).toEqual({ type: 'register' });
      expect(CommandParser.parse('＋１ Kai')).toEqual({
        type: 'register',
        guestName: 'Kai',
      });
      expect(CommandParser.parse('Kai＋１')).toEqual({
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

    it('accepts full-width minus sign', () => {
      expect(CommandParser.parse('－1')).toEqual({ type: 'cancel' });
      expect(CommandParser.parse('－1 Kai')).toEqual({
        type: 'cancel',
        guestName: 'Kai',
      });
      expect(CommandParser.parse('Kai －1')).toEqual({
        type: 'cancel',
        guestName: 'Kai',
      });
      expect(CommandParser.parse('Kai－1')).toEqual({
        type: 'cancel',
        guestName: 'Kai',
      });
    });

    it('accepts full-width digit one', () => {
      expect(CommandParser.parse('－１')).toEqual({ type: 'cancel' });
      expect(CommandParser.parse('-１')).toEqual({ type: 'cancel' });
      expect(CommandParser.parse('－１ Kai')).toEqual({
        type: 'cancel',
        guestName: 'Kai',
      });
      expect(CommandParser.parse('Kai－１')).toEqual({
        type: 'cancel',
        guestName: 'Kai',
      });
    });
  });

  describe('not a command', () => {
    it('returns null for empty or blank message', () => {
      expect(CommandParser.parse('')).toBeNull();
      expect(CommandParser.parse('   ')).toBeNull();
    });

    it('returns null for normal chat', () => {
      expect(CommandParser.parse('hello')).toBeNull();
      expect(CommandParser.parse('明天要打球嗎')).toBeNull();
    });

    it('returns null when number is not 1', () => {
      expect(CommandParser.parse('+2')).toBeNull();
      expect(CommandParser.parse('-2')).toBeNull();
      expect(CommandParser.parse('Kai +2')).toBeNull();
      expect(CommandParser.parse('＋２')).toBeNull();
      expect(CommandParser.parse('＋１０')).toBeNull();
    });

    it('returns null when sign and number are separated', () => {
      expect(CommandParser.parse('+ 1')).toBeNull();
      expect(CommandParser.parse('- 1')).toBeNull();
    });

    it('returns null when guestName before sign contains whitespace', () => {
      expect(CommandParser.parse('今天 好累 +1')).toBeNull();
      expect(CommandParser.parse('今天 好累 -1')).toBeNull();
    });

    it('returns null when text follows guestName-first command', () => {
      expect(CommandParser.parse('Kai +1 明天')).toBeNull();
    });
  });
});

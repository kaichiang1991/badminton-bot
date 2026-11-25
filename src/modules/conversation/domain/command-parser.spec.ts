import { CommandParser } from './command-parser.js';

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

  describe('ping', () => {
    it('parse `ping` to { type: "ping" }', () => {
      expect(CommandParser.parse('ping')).toEqual({ type: 'ping' });
    });

    it('ignores case and surrounding whitespace', () => {
      expect(CommandParser.parse('PING')).toEqual({ type: 'ping' });
      expect(CommandParser.parse('  Ping  ')).toEqual({ type: 'ping' });
    });

    it('returns null when ping is part of a sentence', () => {
      expect(CommandParser.parse('ping 一下')).toBeNull();
      expect(CommandParser.parse('pinging')).toBeNull();
    });
  });
});

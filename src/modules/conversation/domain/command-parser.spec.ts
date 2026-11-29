import { CommandParser } from './command-parser.js';

describe('CommandParser', () => {
  describe('register', () => {
    it('parse `+1` to { type: "register" }', () => {
      const command = CommandParser.parse('+1');
      expect(command).toEqual({ type: 'register' });
    });

    it('parse with name', () => {
      const command = CommandParser.parse('+1 Kai');
      expect(command).toEqual({ type: 'register', name: 'Kai' });
    });

    it('returns null when no space between sign and name', () => {
      expect(CommandParser.parse('+1Kai')).toBeNull();
      expect(CommandParser.parse('+10')).toBeNull();
    });

    it('parse with name before sign', () => {
      const command = CommandParser.parse('Kai +1');
      expect(command).toEqual({ type: 'register', name: 'Kai' });
    });

    it('trims whitespace around message and name', () => {
      expect(CommandParser.parse('  +1  ')).toEqual({ type: 'register' });
      expect(CommandParser.parse('  +1   Kai  ')).toEqual({
        type: 'register',
        name: 'Kai',
      });
      expect(CommandParser.parse('  Kai   +1  ')).toEqual({
        type: 'register',
        name: 'Kai',
      });

      expect(CommandParser.parse('Kai+1')).toEqual({
        type: 'register',
        name: 'Kai',
      });
    });

    it('accepts full-width plus sign', () => {
      expect(CommandParser.parse('＋1')).toEqual({ type: 'register' });
      expect(CommandParser.parse('＋1 Kai')).toEqual({
        type: 'register',
        name: 'Kai',
      });
      expect(CommandParser.parse('Kai ＋1')).toEqual({
        type: 'register',
        name: 'Kai',
      });
      expect(CommandParser.parse('Kai＋1')).toEqual({
        type: 'register',
        name: 'Kai',
      });
    });

    it('accepts full-width digit one', () => {
      expect(CommandParser.parse('＋１')).toEqual({ type: 'register' });
      expect(CommandParser.parse('+１')).toEqual({ type: 'register' });
      expect(CommandParser.parse('＋１ Kai')).toEqual({
        type: 'register',
        name: 'Kai',
      });
      expect(CommandParser.parse('Kai＋１')).toEqual({
        type: 'register',
        name: 'Kai',
      });
    });
  });

  describe('cancel', () => {
    it('parse `-1` to { type: "cancel" }', () => {
      const command = CommandParser.parse('-1');
      expect(command).toEqual({ type: 'cancel' });
    });

    it('parse with name', () => {
      expect(CommandParser.parse('-1 Kai')).toEqual({
        type: 'cancel',
        name: 'Kai',
      });
    });

    it('returns null when no space between sign and name', () => {
      expect(CommandParser.parse('-1Kai')).toBeNull();
      expect(CommandParser.parse('-10')).toBeNull();
    });

    it('parse with name before sign', () => {
      expect(CommandParser.parse('Kai -1')).toEqual({
        type: 'cancel',
        name: 'Kai',
      });
      expect(CommandParser.parse('Kai-1')).toEqual({
        type: 'cancel',
        name: 'Kai',
      });
    });

    it('accepts full-width minus sign', () => {
      expect(CommandParser.parse('－1')).toEqual({ type: 'cancel' });
      expect(CommandParser.parse('－1 Kai')).toEqual({
        type: 'cancel',
        name: 'Kai',
      });
      expect(CommandParser.parse('Kai －1')).toEqual({
        type: 'cancel',
        name: 'Kai',
      });
      expect(CommandParser.parse('Kai－1')).toEqual({
        type: 'cancel',
        name: 'Kai',
      });
    });

    it('accepts full-width digit one', () => {
      expect(CommandParser.parse('－１')).toEqual({ type: 'cancel' });
      expect(CommandParser.parse('-１')).toEqual({ type: 'cancel' });
      expect(CommandParser.parse('－１ Kai')).toEqual({
        type: 'cancel',
        name: 'Kai',
      });
      expect(CommandParser.parse('Kai－１')).toEqual({
        type: 'cancel',
        name: 'Kai',
      });
    });

    it('parse `請假` as cancel', () => {
      expect(CommandParser.parse('請假')).toEqual({ type: 'cancel' });
      expect(CommandParser.parse('  請假  ')).toEqual({ type: 'cancel' });
    });

    it('parse `請假` with name', () => {
      expect(CommandParser.parse('請假 Kai')).toEqual({
        type: 'cancel',
        name: 'Kai',
      });
    });

    it('parse name before `請假`', () => {
      expect(CommandParser.parse('Kai 請假')).toEqual({
        type: 'cancel',
        name: 'Kai',
      });
      expect(CommandParser.parse('  Kai   請假  ')).toEqual({
        type: 'cancel',
        name: 'Kai',
      });
    });

    it('requires a space between name and `請假`', () => {
      expect(CommandParser.parse('請假Kai')).toBeNull();
      expect(CommandParser.parse('Kai請假')).toBeNull();
      expect(CommandParser.parse('明天請假')).toBeNull();
    });

    it('returns null when `請假` is part of a sentence', () => {
      expect(CommandParser.parse('今天 好累 請假')).toBeNull();
      expect(CommandParser.parse('Kai 請假 明天')).toBeNull();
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

    it('returns null when name before sign contains whitespace', () => {
      expect(CommandParser.parse('今天 好累 +1')).toBeNull();
      expect(CommandParser.parse('今天 好累 -1')).toBeNull();
    });

    it('returns null when text follows name-first command', () => {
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

  // 參數的細節在 slash-command-parser.spec.ts，這裡只看有沒有走到那條路徑
  describe('slash command', () => {
    it('parses a slash command', () => {
      expect(CommandParser.parse('/season 2026/12/2 12')).toEqual({
        type: 'open-season',
        startDate: '2026-12-02',
        count: 12,
      });
    });

    it('returns invalid-usage when the arguments are wrong', () => {
      expect(CommandParser.parse('/season abc')).toEqual({
        type: 'invalid-usage',
        command: 'season',
      });
    });

    it('passes the mentioned users to the slash command', () => {
      expect(CommandParser.parse('/add @Kai', ['U1'])).toEqual({
        type: 'add-season-members',
        mentionedUserIds: ['U1'],
      });
    });

    it('returns invalid-usage for `/add` when nobody is mentioned', () => {
      expect(CommandParser.parse('/add @Kai')).toEqual({
        type: 'invalid-usage',
        command: 'add',
      });
    });

    it('ignores the mentioned users for plain commands', () => {
      expect(CommandParser.parse('+1', ['U1'])).toEqual({ type: 'register' });
      expect(CommandParser.parse('hello @Kai', ['U1'])).toBeNull();
    });

    it('parses `/pause` with and without a date', () => {
      expect(CommandParser.parse('/pause')).toEqual({ type: 'pause' });
      expect(CommandParser.parse('/pause 2026/12/30')).toEqual({
        type: 'pause',
        date: '2026-12-30',
      });
    });

    it('parses `/resume` with and without a date', () => {
      expect(CommandParser.parse('/resume')).toEqual({ type: 'resume' });
      expect(CommandParser.parse('/resume 2026/12/30')).toEqual({
        type: 'resume',
        date: '2026-12-30',
      });
    });

    it('returns null for an unknown slash command', () => {
      expect(CommandParser.parse('/unknown')).toBeNull();
    });

    it('does not fall back to plain commands when the message starts with a slash', () => {
      expect(CommandParser.parse('/abc +1')).toBeNull();
      expect(CommandParser.parse('/ping')).toBeNull();
      expect(CommandParser.parse('／abc -1')).toBeNull();
    });
  });
});

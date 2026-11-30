import { SlashCommandParser } from './slash-command-parser.js';

const INVALID_SEASON = { type: 'invalid-usage', command: 'season' };
const INVALID_ADD = { type: 'invalid-usage', command: 'add' };
const INVALID_PAUSE = { type: 'invalid-usage', command: 'pause' };
const INVALID_RESUME = { type: 'invalid-usage', command: 'resume' };
const INVALID_DETAIL = { type: 'invalid-usage', command: 'detail' };

describe('SlashCommandParser', () => {
  describe('isSlashCommand', () => {
    it('is true when the message starts with a slash', () => {
      expect(SlashCommandParser.isSlashCommand('/season')).toBe(true);
      expect(SlashCommandParser.isSlashCommand('  /unknown')).toBe(true);
    });

    it('accepts a full-width slash', () => {
      expect(SlashCommandParser.isSlashCommand('／season')).toBe(true);
    });

    it('is false for other messages', () => {
      expect(SlashCommandParser.isSlashCommand('+1')).toBe(false);
      expect(SlashCommandParser.isSlashCommand('a/b')).toBe(false);
      expect(SlashCommandParser.isSlashCommand('')).toBe(false);
    });
  });

  describe('not a known slash command', () => {
    it('returns null when the message does not start with a slash', () => {
      expect(SlashCommandParser.parse('season 2026/12/2 12')).toBeNull();
    });

    it('returns null for an unknown name', () => {
      expect(SlashCommandParser.parse('/unknown')).toBeNull();
      expect(SlashCommandParser.parse('/unknown 2026/12/2 12')).toBeNull();
    });

    it('returns null when the name only starts with a known one', () => {
      expect(SlashCommandParser.parse('/seasonal 2026/12/2 12')).toBeNull();
    });

    it('returns null for a slash alone', () => {
      expect(SlashCommandParser.parse('/')).toBeNull();
      expect(SlashCommandParser.parse('/ season 2026/12/2 12')).toBeNull();
    });

    it('does not treat inherited object keys as names', () => {
      expect(SlashCommandParser.parse('/toString')).toBeNull();
      expect(SlashCommandParser.parse('/constructor')).toBeNull();
    });
  });

  describe('/season', () => {
    it('parses the start date and the count', () => {
      expect(SlashCommandParser.parse('/season 2026/12/2 12')).toEqual({
        type: 'open-season',
        startDate: '2026-12-02',
        count: 12,
      });
    });

    it('accepts a zero-padded date', () => {
      expect(SlashCommandParser.parse('/season 2026/01/07 1')).toEqual({
        type: 'open-season',
        startDate: '2026-01-07',
        count: 1,
      });
    });

    it('accepts a leap day', () => {
      expect(SlashCommandParser.parse('/season 2028/2/29 8')).toEqual({
        type: 'open-season',
        startDate: '2028-02-29',
        count: 8,
      });
    });

    it('accepts the maximum count', () => {
      expect(SlashCommandParser.parse('/season 2026/12/2 30')).toEqual({
        type: 'open-season',
        startDate: '2026-12-02',
        count: 30,
      });
    });

    it('ignores the case of the name', () => {
      expect(SlashCommandParser.parse('/Season 2026/12/2 12')).toEqual({
        type: 'open-season',
        startDate: '2026-12-02',
        count: 12,
      });
    });

    it('ignores surrounding and repeated whitespace', () => {
      expect(SlashCommandParser.parse('  /season   2026/12/2   12  ')).toEqual({
        type: 'open-season',
        startDate: '2026-12-02',
        count: 12,
      });
    });

    it('accepts full-width slash, digits and spaces', () => {
      expect(
        SlashCommandParser.parse('／season　２０２６／１２／２　１２'),
      ).toEqual({
        type: 'open-season',
        startDate: '2026-12-02',
        count: 12,
      });
    });

    describe('invalid usage', () => {
      it.each([
        ['no arguments', '/season'],
        ['the count is missing', '/season 2026/12/2'],
        ['there are too many arguments', '/season 2026/12/2 12 extra'],
        ['the arguments are swapped', '/season 12 2026/12/2'],
      ])('when %s', (_, text) => {
        expect(SlashCommandParser.parse(text)).toEqual(INVALID_SEASON);
      });

      it.each([
        ['is not a date', '/season abc 12'],
        ['uses dashes', '/season 2026-12-02 12'],
        ['has no year', '/season 12/2 12'],
        ['has a two-digit year', '/season 26/12/2 12'],
        ['has month 13', '/season 2026/13/1 12'],
        ['has month 0', '/season 2026/0/1 12'],
        ['has day 0', '/season 2026/12/0 12'],
        ['does not exist', '/season 2026/2/30 12'],
        ['is Feb 29 in a non-leap year', '/season 2026/2/29 12'],
      ])('when the date %s', (_, text) => {
        expect(SlashCommandParser.parse(text)).toEqual(INVALID_SEASON);
      });

      it.each([
        ['is zero', '/season 2026/12/2 0'],
        ['is negative', '/season 2026/12/2 -3'],
        ['is a decimal', '/season 2026/12/2 1.5'],
        ['is not a number', '/season 2026/12/2 twelve'],
        ['has a unit', '/season 2026/12/2 12次'],
        ['has a leading zero', '/season 2026/12/2 012'],
        ['is over the limit', '/season 2026/12/2 31'],
        [
          'is too large to be an integer',
          '/season 2026/12/2 99999999999999999',
        ],
      ])('when the count %s', (_, text) => {
        expect(SlashCommandParser.parse(text)).toEqual(INVALID_SEASON);
      });
    });
  });

  describe('/add', () => {
    it('parses the mentioned users', () => {
      expect(SlashCommandParser.parse('/add @Kai @Amy', ['U1', 'U2'])).toEqual({
        type: 'add-season-members',
        mentionedUserIds: ['U1', 'U2'],
      });
    });

    it('accepts a single mention', () => {
      expect(SlashCommandParser.parse('/add @Kai', ['U1'])).toEqual({
        type: 'add-season-members',
        mentionedUserIds: ['U1'],
      });
    });

    it('removes duplicated mentions and keeps the first order', () => {
      expect(
        SlashCommandParser.parse('/add @Kai @Amy @Kai', ['U1', 'U2', 'U1']),
      ).toEqual({
        type: 'add-season-members',
        mentionedUserIds: ['U1', 'U2'],
      });
    });

    it('ignores the text arguments', () => {
      // 顯示名稱可以有空白，文字切出來的參數數量和 mention 人數不一定一樣
      expect(SlashCommandParser.parse('/add @Kai Chiang', ['U1'])).toEqual({
        type: 'add-season-members',
        mentionedUserIds: ['U1'],
      });
      expect(SlashCommandParser.parse('/add', ['U1'])).toEqual({
        type: 'add-season-members',
        mentionedUserIds: ['U1'],
      });
    });

    it('ignores the case of the name and accepts a full-width slash', () => {
      expect(SlashCommandParser.parse('／ADD @Kai', ['U1'])).toEqual({
        type: 'add-season-members',
        mentionedUserIds: ['U1'],
      });
    });

    describe('invalid usage', () => {
      it.each([
        ['there is no argument', '/add'],
        ['the name is plain text, not a mention', '/add Kai'],
        ['the text looks like a mention', '/add @Kai'],
      ])('when nobody is mentioned and %s', (_, text) => {
        expect(SlashCommandParser.parse(text)).toEqual(INVALID_ADD);
        expect(SlashCommandParser.parse(text, [])).toEqual(INVALID_ADD);
      });
    });

    it('does not pass mentions to other commands', () => {
      expect(SlashCommandParser.parse('/season 2026/12/2 12', ['U1'])).toEqual({
        type: 'open-season',
        startDate: '2026-12-02',
        count: 12,
      });
    });
  });

  describe('/pause', () => {
    it('parses without a date', () => {
      expect(SlashCommandParser.parse('/pause')).toStrictEqual({
        type: 'pause',
      });
    });

    it('parses the date', () => {
      expect(SlashCommandParser.parse('/pause 2026/12/30')).toStrictEqual({
        type: 'pause',
        date: '2026-12-30',
      });
    });

    it('accepts a date without zero padding', () => {
      expect(SlashCommandParser.parse('/pause 2027/1/6')).toStrictEqual({
        type: 'pause',
        date: '2027-01-06',
      });
    });

    it('does not check whether the date is a play day', () => {
      // 2026/12/31 是週四；是不是打球日由 attendance 判斷
      expect(SlashCommandParser.parse('/pause 2026/12/31')).toStrictEqual({
        type: 'pause',
        date: '2026-12-31',
      });
    });

    it('ignores the case of the name and surrounding whitespace', () => {
      expect(SlashCommandParser.parse('  /Pause   2026/12/30  ')).toStrictEqual(
        { type: 'pause', date: '2026-12-30' },
      );
    });

    it('accepts full-width slash and digits', () => {
      expect(
        SlashCommandParser.parse('／pause　２０２６／１２／３０'),
      ).toStrictEqual({ type: 'pause', date: '2026-12-30' });
    });

    it('ignores mentions', () => {
      expect(SlashCommandParser.parse('/pause', ['U1'])).toStrictEqual({
        type: 'pause',
      });
    });

    describe('invalid usage', () => {
      it.each([
        ['there are too many arguments', '/pause 2026/12/30 extra'],
        ['the date is not a date', '/pause abc'],
        ['the date uses dashes', '/pause 2026-12-30'],
        ['the date has no year', '/pause 12/30'],
        ['the date does not exist', '/pause 2026/2/30'],
      ])('when %s', (_, text) => {
        expect(SlashCommandParser.parse(text)).toEqual(INVALID_PAUSE);
      });
    });

    it('returns null when the name only starts with pause', () => {
      expect(SlashCommandParser.parse('/paused')).toBeNull();
    });
  });

  // 參數規則跟 /pause 共用同一個 parser，這裡只確認有接上、type 沒有接錯
  describe('/resume', () => {
    it('parses without a date', () => {
      expect(SlashCommandParser.parse('/resume')).toStrictEqual({
        type: 'resume',
      });
    });

    it('parses the date', () => {
      expect(SlashCommandParser.parse('/resume 2026/12/30')).toStrictEqual({
        type: 'resume',
        date: '2026-12-30',
      });
    });

    it('ignores the case of the name and accepts full-width characters', () => {
      expect(
        SlashCommandParser.parse('／Resume　２０２６／１２／３０'),
      ).toStrictEqual({ type: 'resume', date: '2026-12-30' });
    });

    describe('invalid usage', () => {
      it.each([
        ['there are too many arguments', '/resume 2026/12/30 extra'],
        ['the date is not a date', '/resume abc'],
        ['the date does not exist', '/resume 2026/2/30'],
      ])('when %s', (_, text) => {
        expect(SlashCommandParser.parse(text)).toEqual(INVALID_RESUME);
      });
    });

    it('returns null when the name only starts with resume', () => {
      expect(SlashCommandParser.parse('/resumed')).toBeNull();
    });
  });

  describe('/detail', () => {
    it('parses without arguments', () => {
      expect(SlashCommandParser.parse('/detail')).toStrictEqual({
        type: 'show-season',
      });
    });

    it('ignores surrounding spaces', () => {
      expect(SlashCommandParser.parse('  /detail  ')).toStrictEqual({
        type: 'show-season',
      });
    });

    it('ignores the case of the name and accepts full-width characters', () => {
      expect(SlashCommandParser.parse('／ＤＥＴＡＩＬ')).toStrictEqual({
        type: 'show-season',
      });
    });

    it('ignores mentions', () => {
      expect(SlashCommandParser.parse('/detail', ['U1'])).toStrictEqual({
        type: 'show-season',
      });
    });

    describe('invalid usage', () => {
      it.each([
        ['there is an argument', '/detail abc'],
        ['there is a date', '/detail 2026/12/30'],
        ['there are many arguments', '/detail a b'],
      ])('when %s', (_, text) => {
        expect(SlashCommandParser.parse(text)).toEqual(INVALID_DETAIL);
      });
    });

    it('returns null when the name only starts with detail', () => {
      expect(SlashCommandParser.parse('/details')).toBeNull();
    });
  });
});

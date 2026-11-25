import { Matcher } from './matcher.js';

describe('Matcher', () => {
  describe('create instance', () => {
    it('with keyword', () => {
      const matcher = Matcher.keyword('test');
      expect(matcher).toBeInstanceOf(Matcher);
    });

    it('with exact', () => {
      const matcher = Matcher.exact('test');
      expect(matcher).toBeInstanceOf(Matcher);
    });

    it('with regex', () => {
      const matcher = Matcher.regex(/test/);
      expect(matcher).toBeInstanceOf(Matcher);
    });

    it('throws when empty string', () => {
      expect(() => Matcher.keyword('')).toThrow('Value cannot be empty');
      expect(() => Matcher.exact('')).toThrow('Value cannot be empty');
      expect(() => Matcher.keyword('   ')).toThrow('Value cannot be empty');
      expect(() => Matcher.exact('   ')).toThrow('Value cannot be empty');
    });
  });

  describe('keyword', () => {
    it('trims value', () => {
      const toCompare = Matcher.keyword('aaa');
      expect(Matcher.keyword('  aaa  ').equals(toCompare)).toBe(true);
    });

    it('not contains keyword', () => {
      expect(Matcher.keyword('a').matches('b')).toBe(false);
    });

    it('contains keyword', () => {
      expect(Matcher.keyword('a').matches('aaa')).toBe(true);
    });

    it('contains with space', () => {
      expect(Matcher.keyword('a').matches('aaa ')).toBe(true);
      expect(Matcher.keyword(' a ').matches('aaa ')).toBe(true);
    });
  });

  describe('exact', () => {
    it('trims value', () => {
      expect(Matcher.exact(' aaa  ').equals(Matcher.exact('aaa'))).toBe(true);
    });

    it('not exact match', () => {
      expect(Matcher.exact('aaa').matches('aaab')).toBe(false);
    });

    it('ignores surrounding whitespace of the message', () => {
      expect(Matcher.exact('名單').matches('  名單\n')).toBe(true);
    });

    it('keeps inner whitespace significant', () => {
      expect(Matcher.exact('打球').matches('打 球')).toBe(false);
    });
  });

  describe('regex', () => {
    it('matches', () => {
      expect(Matcher.regex(/^幾點/).matches('幾點打球？')).toBe(true);
    });

    it('does not match', () => {
      expect(Matcher.regex(/^幾點/).matches('明天幾點')).toBe(false);
    });

    it('tests against the trimmed message', () => {
      expect(Matcher.regex(/^名單$/).matches(' 名單 ')).toBe(true);
    });

    it('keeps flags', () => {
      expect(Matcher.regex(/ping/i).matches('PING')).toBe(true);
    });
  });

  describe('match', () => {
    it('returns empty groups when keyword matches', () => {
      expect(Matcher.keyword('a').match('aaa')).toEqual({});
    });

    it('returns empty groups when exact matches', () => {
      expect(Matcher.exact('名單').match(' 名單 ')).toEqual({});
    });

    it('returns null when not matched', () => {
      expect(Matcher.keyword('a').match('b')).toBeNull();
      expect(Matcher.exact('a').match('ab')).toBeNull();
      expect(Matcher.regex(/^a$/).match('ab')).toBeNull();
    });

    it('returns empty groups when regex has no named group', () => {
      expect(Matcher.regex(/^a/).match('abc')).toEqual({});
    });

    it('returns named groups of regex', () => {
      expect(
        Matcher.regex(/^\+1\s+(?<guestName>.+)$/).match('+1 Kai'),
      ).toEqual({ guestName: 'Kai' });
    });

    it('omits named groups that did not participate in the match', () => {
      expect(
        Matcher.regex(/^\+1(?:\s+(?<guestName>.+))?$/).match('+1'),
      ).toEqual({});
    });
  });

  describe('equals', () => {
    it('is false across kinds with the same value', () => {
      expect(Matcher.keyword('a').equals(Matcher.exact('a'))).toBe(false);
    });

    it('compares regex by pattern and flags', () => {
      expect(Matcher.regex(/a/gi).equals(Matcher.regex(/a/gi))).toBe(true);
      expect(Matcher.regex(/a/).equals(Matcher.regex(/b/))).toBe(false);
      expect(Matcher.regex(/a/).equals(Matcher.regex(/a/i))).toBe(false);
    });
  });
});

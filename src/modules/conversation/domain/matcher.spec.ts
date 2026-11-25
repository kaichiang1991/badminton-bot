class Matcher {
  readonly value: string;
  private constructor(value: string) {
    this.value = value.trim();
    if (this.value.length === 0) throw new Error('Value cannot be empty');
  }
  static keyword(value: string) {
    return new Matcher(value);
  }

  static exact(value: string) {
    return new Matcher(value);
  }

  static regex(regExp: RegExp) {
    return new Matcher(regExp.toString());
  }

  equals(toCompare: Matcher): boolean {
    return this.value === toCompare.value;
  }

  matches(text: string) {
    const trimed = text.trim();
    return trimed.includes(this.value);
  }
}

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
});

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

    it('trims value', () => {
      const toCompare = Matcher.keyword('aaa');
      expect(Matcher.keyword('  aaa  ').equals(toCompare)).toBe(true);
    });

    it('throws when empty string', () => {
      expect(() => Matcher.keyword('')).toThrow('Value cannot be empty');
      expect(() => Matcher.exact('')).toThrow('Value cannot be empty');
      expect(() => Matcher.keyword('   ')).toThrow('Value cannot be empty');
    });
  });
});

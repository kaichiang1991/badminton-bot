class Matcher {
  private constructor(private value: string) {}
  static keyword(value: string) {
    return new Matcher(value);
  }

  static exact(value: string) {
    return new Matcher(value);
  }

  static regex(regExp: RegExp) {
    return new Matcher(regExp.toString());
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
  });
});

import { Matcher } from './matcher.js';
import { ReplyRule } from './reply-rule.js';

describe('ReplyRule', () => {
  it('establish with factory', () => {
    const rule = ReplyRule.of(Matcher.exact('ping'), 'pong');
    expect(rule).toBeInstanceOf(ReplyRule);
  });

  it('reply cannot be empty', () => {
    expect(() => ReplyRule.of(Matcher.exact('ping'), '')).toThrowError(
      'Value cannot be empty',
    );

    expect(() => ReplyRule.of(Matcher.exact('ping'), '   ')).toThrowError(
      'Value cannot be empty',
    );
  });

  it('reply with trimmed string', () => {
    const rule = ReplyRule.of(Matcher.exact('ping'), ' po ng ');
    expect(rule.replyTo('ping')).toBe('po ng');
  });

  it('reply null when input does not match', () => {
    const rule = ReplyRule.of(Matcher.exact('ping'), 'pong');
    expect(rule.replyTo('invalid input')).toBeNull();
  });

  it('only matcher and reply identical is equal', () => {
    const matcher1 = Matcher.exact('ping');
    const matcher2 = Matcher.keyword('ping');

    expect(
      ReplyRule.of(matcher1, 'pong').equals(ReplyRule.of(matcher2, 'pong')),
    ).toBe(false);

    expect(
      ReplyRule.of(matcher1, 'pong1').equals(ReplyRule.of(matcher1, 'pong2')),
    ).toBe(false);

    expect(
      ReplyRule.of(matcher1, 'pong1').equals(ReplyRule.of(matcher2, 'pong2')),
    ).toBe(false);

    expect(
      ReplyRule.of(matcher1, 'pong').equals(
        ReplyRule.of(Matcher.exact('ping'), 'pong'),
      ),
    ).toBe(true);
  });
});

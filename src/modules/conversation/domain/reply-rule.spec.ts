import { Matcher } from './matcher.js';
import { ValueObject } from '../../../shared/domain/index.js';

type ReplyRuleProps = {
  matcher: Matcher;
  reply: string;
};
class ReplyRule extends ValueObject<ReplyRuleProps> {
  static of(matcher: Matcher, reply: string) {
    return new ReplyRule({ matcher, reply: ReplyRule.nonBlank(reply) });
  }

  private static nonBlank(value: string): string {
    const trimmed = value.trim();
    if (trimmed.length === 0) {
      throw new Error('Value cannot be empty');
    }
    return trimmed;
  }

  replyTo(input: string): string | null {
    return this.props.matcher.matches(input) ? this.props.reply : null;
  }
}

describe('ReplyRule', () => {
  it('establish with factory', () => {
    const rule = ReplyRule.of(Matcher.exact('ping'), 'pong');
    expect(rule).toBeInstanceOf(ReplyRule);
  });

  it('reply cannot be empty', () => {
    expect(() => ReplyRule.of(Matcher.exact('ping'), '')).toThrowError(
      'Value cannot be empty',
    );
  });

  it('trims reply only in beginning and end', () => {
    const rule = ReplyRule.of(Matcher.exact('ping'), ' po ng ');
    expect(rule.replyTo('ping')).toBe('po ng');
  });
});

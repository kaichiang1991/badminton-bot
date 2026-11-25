import { Matcher } from './matcher.js';
import { ValueObject } from '../../../shared/domain/index.js';

type ReplyRuleProps = {
  matcher: Matcher;
  reply: string;
};

export class ReplyRule extends ValueObject<ReplyRuleProps> {
  private constructor(props: ReplyRuleProps) {
    super(props);
  }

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

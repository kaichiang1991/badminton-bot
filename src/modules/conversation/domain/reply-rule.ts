import { ValueObject } from '../../../shared/domain/index.js';
import { Matcher } from './matcher.js';

interface ReplyRuleProps {
  matcher: Matcher;
  response: string;
}

/**
 * 值物件：一條自動回覆規則。
 * 規則寫死在程式（見 reply-rules.ts），沒有身分也不會被修改，所以是值物件而不是聚合。
 */
export class ReplyRule extends ValueObject<ReplyRuleProps> {
  private constructor(props: ReplyRuleProps) {
    super(props);
  }

  static of(matcher: Matcher, response: string): ReplyRule {
    const trimmed = response?.trim();
    if (!trimmed) throw new Error('ReplyRule 的回覆內容不可為空');
    return new ReplyRule({ matcher, response: trimmed });
  }

  get response(): string {
    return this.props.response;
  }

  matches(text: string): boolean {
    return this.props.matcher.matches(text);
  }
}

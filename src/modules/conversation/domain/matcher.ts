import { ValueObject } from '../../../shared/domain/index.js';

type MatcherProps =
  | { kind: 'keyword'; value: string }
  | { kind: 'exact'; value: string }
  | { kind: 'regex'; pattern: string; flags: string };

/**
 * 自動回覆規則的比對條件。
 * - keyword：訊息包含 value
 * - exact：訊息（去掉頭尾空白）等於 value
 * - regex：訊息（去掉頭尾空白）符合 pattern
 *
 * regex 存成 pattern + flags 字串而不是 RegExp：
 * ValueObject.equals 用 JSON.stringify 比較，RegExp 會被序列化成 {}。
 */
export class Matcher extends ValueObject<MatcherProps> {
  private constructor(props: MatcherProps) {
    super(props);
  }

  static keyword(value: string): Matcher {
    return new Matcher({ kind: 'keyword', value: Matcher.nonBlank(value) });
  }

  static exact(value: string): Matcher {
    return new Matcher({ kind: 'exact', value: Matcher.nonBlank(value) });
  }

  static regex(regExp: RegExp): Matcher {
    return new Matcher({
      kind: 'regex',
      pattern: regExp.source,
      flags: regExp.flags,
    });
  }

  matches(text: string): boolean {
    const trimmed = text.trim();
    switch (this.props.kind) {
      case 'keyword':
        return trimmed.includes(this.props.value);
      case 'exact':
        return trimmed === this.props.value;
      case 'regex':
        return new RegExp(this.props.pattern, this.props.flags).test(trimmed);
    }
  }

  private static nonBlank(value: string): string {
    const trimmed = value.trim();
    if (trimmed.length === 0) {
      throw new Error('Value cannot be empty');
    }
    return trimmed;
  }
}

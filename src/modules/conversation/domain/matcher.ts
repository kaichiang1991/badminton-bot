import { ValueObject } from '../../../shared/domain/index.js';

type MatcherProps =
  | { kind: 'keyword'; value: string }
  | { kind: 'exact'; value: string }
  | { kind: 'regex'; pattern: string; flags: string };

/**
 * 文字訊息的比對條件。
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

  private static nonBlank(value: string): string {
    const trimmed = value.trim();
    if (trimmed.length === 0) {
      throw new Error('Value cannot be empty');
    }
    return trimmed;
  }

  matches(text: string): boolean {
    return this.match(text) !== null;
  }

  /**
   * 命中時回傳 regex 的 named groups，沒命中回傳 null。
   * keyword / exact 沒有群組，命中時回傳 {}；沒有參與比對的群組（值為 undefined）不會出現在結果裡。
   */
  match(text: string): Record<string, string> | null {
    const trimmed = text.trim();
    switch (this.props.kind) {
      case 'keyword':
        return trimmed.includes(this.props.value) ? {} : null;
      case 'exact':
        return trimmed === this.props.value ? {} : null;
      case 'regex': {
        const result = new RegExp(this.props.pattern, this.props.flags).exec(
          trimmed,
        );
        if (!result) return null;
        return Object.fromEntries(
          Object.entries(result.groups ?? {}).filter(
            (entry): entry is [string, string] => entry[1] !== undefined,
          ),
        );
      }
    }
  }
}

import { ValueObject } from '../../../shared/domain/index.js';

export type MatcherKind = 'keyword' | 'exact' | 'regex';

interface MatcherProps {
  kind: MatcherKind;
  pattern: string;
  flags: string;
}

/**
 * 值物件：判斷一段訊息是否符合條件。
 * regex 存成字串（source + flags），比對時才建 RegExp，讓值物件保持可比較、可序列化。
 */
export class Matcher extends ValueObject<MatcherProps> {
  private constructor(props: MatcherProps) {
    super(props);
  }

  /** 訊息「包含」關鍵字。 */
  static keyword(keyword: string): Matcher {
    return new Matcher({
      kind: 'keyword',
      pattern: required(keyword),
      flags: '',
    });
  }

  /** 訊息（去頭尾空白後）「完全等於」文字。 */
  static exact(text: string): Matcher {
    return new Matcher({ kind: 'exact', pattern: required(text), flags: '' });
  }

  /** 訊息符合正規表示式。建立時就驗證語法，避免執行期才爆。 */
  static regex(source: string, flags = ''): Matcher {
    new RegExp(required(source), flags);
    return new Matcher({ kind: 'regex', pattern: source, flags });
  }

  get kind(): MatcherKind {
    return this.props.kind;
  }

  matches(text: string): boolean {
    const trimmed = text.trim();
    switch (this.props.kind) {
      case 'keyword':
        return trimmed.includes(this.props.pattern);
      case 'exact':
        return trimmed === this.props.pattern;
      case 'regex':
        return new RegExp(this.props.pattern, this.props.flags).test(trimmed);
    }
  }
}

function required(value: string): string {
  const trimmed = value?.trim();
  if (!trimmed) throw new Error('Matcher 的條件不可為空');
  return trimmed;
}

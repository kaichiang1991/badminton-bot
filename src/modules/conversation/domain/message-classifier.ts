import { Classification, Command } from './classification.js';
import { ReplyRule } from './reply-rule.js';

// 同時接受半形與全形的 + / -，因為手機輸入法常打出全形。
const REGISTER = /^[+＋]1(?:\s+(.+))?$/u;
const CANCEL = /^[-－]1(?:\s+(.+))?$/u;
const SHOW_ROSTER = /^名單$/u;

/**
 * Domain service：判斷一則群組訊息要怎麼處理。
 * 順序：指令 → 自動回覆規則 → 忽略。
 * 不屬於任何一個實體，也沒有狀態，所以是 domain service。
 */
export class MessageClassifier {
  constructor(private readonly rules: readonly ReplyRule[]) {}

  classify(text: string): Classification {
    const trimmed = text.trim();
    if (!trimmed) return { kind: 'ignored' };

    const command = parseCommand(trimmed);
    if (command) return { kind: 'command', command };

    const rule = this.rules.find((r) => r.matches(trimmed));
    if (rule) return { kind: 'reply', text: rule.response };

    return { kind: 'ignored' };
  }
}

function parseCommand(text: string): Command | null {
  if (SHOW_ROSTER.test(text)) return { type: 'show-roster' };

  const register = REGISTER.exec(text);
  if (register) return withGuest('register', register[1]);

  const cancel = CANCEL.exec(text);
  if (cancel) return withGuest('cancel', cancel[1]);

  return null;
}

function withGuest(type: 'register' | 'cancel', name?: string): Command {
  const guestName = name?.trim();
  return guestName ? { type, guestName } : { type };
}

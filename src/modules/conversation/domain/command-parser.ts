import { Command } from './command.js';
import { Matcher } from './matcher.js';

const ParsingMapping = {
  register: [
    // +1 / +1 guestName（符號、數字都接受半形與全形）
    Matcher.regex(/^[+＋][1１](?:\s+(?<guestName>.+))?$/u),
    // guestName +1
    Matcher.regex(/^(?<guestName>\S+?)\s*[+＋][1１]$/u),
  ],
  cancel: [
    // -1 / -1 guestName
    Matcher.regex(/^[-－][1１](?:\s+(?<guestName>.+))?$/u),
    // guestName -1
    Matcher.regex(/^(?<guestName>\S+?)\s*[-－][1１]$/u),
    Matcher.regex(/^請假(?:\s+(?<guestName>.+))?$/u),
  ],
  // 測試 bot 是否正常，不分大小寫
  ping: [Matcher.regex(/^ping$/i)],
} satisfies Record<Command['type'], Matcher[]>;

export class CommandParser {
  static parse(text: string): Command | null {
    const entries = Object.entries(ParsingMapping) as [
      Command['type'],
      Matcher[],
    ][];
    for (const [type, matchers] of entries) {
      for (const matcher of matchers) {
        const groups = matcher.match(text);
        if (!groups) continue;

        const guestName = groups.guestName?.trim();
        return guestName ? { type, guestName } : { type };
      }
    }

    return null;
  }
}

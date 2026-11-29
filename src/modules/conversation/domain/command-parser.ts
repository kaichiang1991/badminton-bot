import { Command, PlainCommand } from './command.js';
import { Matcher } from './matcher.js';
import { SlashCommandParser } from './slash-command-parser.js';

const ParsingMapping = {
  register: [
    // +1 / +1 name（符號、數字都接受半形與全形）
    Matcher.regex(/^[+＋][1１](?:\s+(?<name>.+))?$/u),
    // name +1
    Matcher.regex(/^(?<name>\S+?)\s*[+＋][1１]$/u),
  ],
  cancel: [
    // -1 / -1 name
    Matcher.regex(/^[-－][1１](?:\s+(?<name>.+))?$/u),
    // name -1
    Matcher.regex(/^(?<name>\S+?)\s*[-－][1１]$/u),
    // 請假 / 請假 name（個人請假，同 -1）
    Matcher.regex(/^請假(?:\s+(?<name>.+))?$/u),
    // name 請假：和 -1 不同，中間一定要有空白，
    // 不然「明天請假」「我請假」這類聊天會被當成幫「明天」「我」請假
    Matcher.regex(/^(?<name>\S+)\s+請假$/u),
  ],
  // 測試 bot 是否正常，不分大小寫
  ping: [Matcher.regex(/^ping$/i)],
} satisfies Record<PlainCommand['type'], Matcher[]>;

export class CommandParser {
  /** `mentionedUserIds`：訊息裡 mention 到的人，只有斜線指令（`/add`）會用到 */
  static parse(text: string, mentionedUserIds: string[] = []): Command | null {
    // `/` 開頭一律走斜線指令的路徑，不再比對日常指令（`/abc +1` 不是幫「/abc」報名）
    if (SlashCommandParser.isSlashCommand(text)) {
      return SlashCommandParser.parse(text, mentionedUserIds);
    }

    const entries = Object.entries(ParsingMapping) as [
      PlainCommand['type'],
      Matcher[],
    ][];
    for (const [type, matchers] of entries) {
      for (const matcher of matchers) {
        const groups = matcher.match(text);
        if (!groups) continue;

        const name = groups.name?.trim();
        return name ? { type, name } : { type };
      }
    }

    return null;
  }
}

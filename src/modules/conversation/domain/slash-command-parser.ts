import { SlashCommand, SlashCommandName } from './command.js';

/**
 * 解析某個斜線指令的參數；參數不對回 `null`（由 `SlashCommandParser` 轉成 `invalid-usage`）。
 * `mentionedUserIds` 是訊息裡 mention 到的人，只有 `/add` 這類指令會用到。
 */
type ArgsParser = (
  args: string[],
  mentionedUserIds: string[],
) => SlashCommand | null;

/** `YYYY/M/D` → `YYYY-MM-DD`；格式不對或日期不存在（`2026/2/30`）回 `null` */
const parseDate = (value: string): string | null => {
  const matched = /^(\d{4})\/(\d{1,2})\/(\d{1,2})$/.exec(value);
  if (!matched) return null;

  const [year, month, day] = matched.slice(1).map(Number);
  // Date 會把不存在的日期進位（2/30 → 3/2），轉回來不一樣就是不存在
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) {
    return null;
  }

  const pad = (n: number) => String(n).padStart(2, '0');
  return `${year}-${pad(month)}-${pad(day)}`;
};

/** 正整數（`1`、`12`）；`0`、負數、小數、非數字回 `null` */
const parsePositiveInteger = (value: string): number | null => {
  if (!/^[1-9]\d*$/.test(value)) return null;

  const parsed = Number(value);
  return Number.isSafeInteger(parsed) ? parsed : null;
};

/** 一季最多幾次：`Season` 推算打球週是逐週算的，不設上限的話亂填的大數字會卡住服務 */
export const MAX_SEASON_COUNT = 30;

/** `/season 2026/12/2 12`：起始日、次數（1 ～ `MAX_SEASON_COUNT`） */
const parseOpenSeason: ArgsParser = (args) => {
  if (args.length !== 2) return null;

  const startDate = parseDate(args[0]);
  const count = parsePositiveInteger(args[1]);
  if (startDate === null || count === null) return null;
  if (count > MAX_SEASON_COUNT) return null;

  return { type: 'open-season', startDate, count };
};

/**
 * `/add @A @B`：只看 mention，不看文字參數。
 * mention 在文字裡是 `@顯示名稱`，名稱可以有空白，從文字切不出是誰；userId 由呼叫端另外帶進來。
 * 同一個人被 mention 兩次只算一次，順序照第一次出現。
 */
const parseAddSeasonMembers: ArgsParser = (_args, mentionedUserIds) => {
  const unique = [...new Set(mentionedUserIds)];
  if (unique.length === 0) return null;

  return { type: 'add-season-members', mentionedUserIds: unique };
};

/**
 * `/pause`、`/resume` 共用：沒有參數（目前場次那週）或一個日期（`/pause 2026/12/30`）。
 * 日期只驗格式與是否存在；是不是打球日、在不在季裡是 `attendance` 的事。
 */
const optionalDateParser =
  (type: 'pause' | 'resume'): ArgsParser =>
  (args) => {
    if (args.length === 0) return { type };
    if (args.length > 1) return null;

    const date = parseDate(args[0]);
    return date === null ? null : { type, date };
  };

const parseShowSeason: ArgsParser = (args: string[]) => {
  if (args.length === 0) return { type: 'show-season' };
  return null;
};

/** 新增斜線指令 = `SlashCommandName` 加一個名字，這裡加一行 */
const ARGS_PARSERS = {
  season: parseOpenSeason,
  add: parseAddSeasonMembers,
  pause: optionalDateParser('pause'),
  resume: optionalDateParser('resume'),
  detail: parseShowSeason,
} satisfies Record<SlashCommandName, ArgsParser>;

const isSlashCommandName = (name: string): name is SlashCommandName =>
  Object.hasOwn(ARGS_PARSERS, name);

/**
 * 所有斜線指令共用的路徑：
 * 切出名字與參數 → 用名字查表 → 交給該指令的 `ArgsParser`。
 * - 不是 `/` 開頭、不認得的名字：`null`（忽略，可能是別的 bot 的指令）
 * - 認得名字但參數不對：`invalid-usage`
 */
export class SlashCommandParser {
  /** 全形的 `／`、數字、空白先轉成半形（NFKC），之後只處理半形 */
  private static normalize(text: string): string {
    return text.normalize('NFKC').trim();
  }

  static isSlashCommand(text: string): boolean {
    return SlashCommandParser.normalize(text).startsWith('/');
  }

  static parse(
    text: string,
    mentionedUserIds: string[] = [],
  ): SlashCommand | null {
    const [head, ...args] = SlashCommandParser.normalize(text).split(/\s+/);
    if (!head.startsWith('/')) return null;

    // 名字不分大小寫（`/Season`）
    const name = head.slice(1).toLowerCase();
    if (!isSlashCommandName(name)) return null;

    return (
      ARGS_PARSERS[name](args, mentionedUserIds) ?? {
        type: 'invalid-usage',
        command: name,
      }
    );
  }
}

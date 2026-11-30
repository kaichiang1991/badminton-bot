# conversation context

解析群組訊息：判斷一則文字訊息是**日常指令**、**斜線指令**，還是**一般聊天（忽略）**。

**狀態：實作中**（`+1` / `-1`、`ping`、`/season`、`/add`、`/pause`、`/resume` 已完成並接到 `line`；`/detail` 已完成，`line` 還沒接；其餘見下方「進度」）

## 職責

- 解析日常指令（`+1`、`-1`、`名單`、`ping`），回傳 `Command`；不是指令就回 `null`
- 解析斜線指令（`/` 開頭的管理指令，目前有 `/season`、`/add`、`/pause`、`/resume`、`/detail`）：全部走 `SlashCommandParser` 這一條路徑；認得名字但參數不對回 `invalid-usage`
- 沒有狀態、沒有 repository，全部放在 domain 層

不負責：執行指令與查資料（屬於 `attendance`），組回覆文字與送出回覆（屬於 `line`）。

**沒有固定文字的自動回覆**：bot 的回覆都需要查資料（動態），所以一律走 `Command`，由 `line/application` 呼叫對應的 use case 後組出回覆文字。新增一種回覆 = 新增一個 `Command` variant。

## 指令格式

`+` / `-` 和數字 `1` 都接受半形與全形（`+1`、`＋1`、`＋１`、`+１`）。

| 訊息 | 意思 | `Command` |
|---|---|---|
| `+1` | 自己報名本週 | `register` |
| `+1 小明` / `小明 +1` / `小明+1` | 幫小明報名 | `register{name}` |
| `-1` / `-1 小明` / `小明 -1` / `小明-1` | 取消 | `cancel{name?}` |
| `請假` / `請假 小明` / `小明 請假` | 同 `-1`（個人請假；整團停打是 `/pause`）。名字和 `請假` 之間一定要有空白 | `cancel{name?}` |
| `名單` | 列出本週名單 | `show-roster` |
| `ping` | 測試 bot 是否正常，回 `pong` | `ping` |

- 名字在後：和 `+1` 之間**要有空白**（`+1小明`、`+10` 回 `null`），避免把 `+10` 當成幫「0」報名
- 名字在前：空白可有可無，名字本身不能有空白（`今天 好累 +1` 回 `null`），避免把句子當成名字
- 訊息頭尾、名字前後的空白都會去掉
- 已知誤判：`1+1`、`B-1` 會被當成指令（名字在前沒有限制開頭字元）

## 斜線指令

`/` 開頭的訊息**一律**走 `SlashCommandParser`，不再比對日常指令（`/abc +1` 不是幫「/abc」報名）。

| 訊息 | 結果 |
|---|---|
| `/season 2026/12/2 12` | `open-season{startDate: '2026-12-02', count: 12}` |
| `/season`、`/season abc 12`、`/season 2026/2/30 12`、`/season 2026/12/2 0`、`/season 2026/12/2 31` | `invalid-usage{command: 'season'}`（`line` 回用法提示） |
| `/add @A @B`（有 mention 到人） | `add-season-members{mentionedUserIds: ['U1', 'U2']}` |
| `/add`、`/add 小明`（沒有 mention 到人） | `invalid-usage{command: 'add'}` |
| `/pause` | `pause{}`（沒有 `date`：目前場次那週） |
| `/pause 2026/12/30` | `pause{date: '2026-12-30'}` |
| `/pause abc`、`/pause 2026/2/30`、`/pause 2026/12/30 extra` | `invalid-usage{command: 'pause'}` |
| `/resume` / `/resume 2026/12/30` | `resume{}` / `resume{date: '2026-12-30'}` |
| `/resume abc`、`/resume 2026/12/30 extra` | `invalid-usage{command: 'resume'}` |
| `/detail` | `show-season` |
| `/detail abc`、`/detail 2026/12/30` | `invalid-usage{command: 'detail'}` |
| `/unknown`、`/seasonal ...`、`/` | `null`（忽略，可能是別的 bot 的指令） |

- 全形的 `／`、數字、空白先用 NFKC 轉成半形；名字不分大小寫（`/Season`）
- `/season` 的參數：剛好兩個；日期是 `YYYY/M/D`（要是存在的日期，不接受 `-`），輸出 `YYYY-MM-DD`；次數是 1～30 的整數（`MAX_SEASON_COUNT`；不接受 `0`、負數、小數、開頭的 `0`、超過 30）
- 日期只驗格式與是否存在，**不檢查是不是過去、是不是打球日**：那是 `attendance` 的事（已決定過去的起始日不擋）
- `/add` 只看 `mentionedUserIds`，**不看文字參數**：mention 在文字裡是 `@顯示名稱`，名稱可以有空白，從文字切不出是誰。userId 由呼叫端（`line`）從 webhook 的 mentionees 取出後帶進來，bot 自己與 `@All` 也由 `line` 先濾掉；`conversation` 不知道 LINE 的 mention 格式
- `/add` 的 `mentionedUserIds` 至少一個、去掉重複（同一個人 mention 兩次只算一次，順序照第一次出現）；一個都沒有就是 `invalid-usage`
- `/pause`、`/resume` 的參數（共用 `optionalDateParser(type)`）：沒有，或剛好一個日期（格式跟 `/season` 的起始日一樣，共用 `parseDate`）。日期只驗格式與是否存在，**不檢查是不是打球日、在不在季裡**：那是 `attendance` 的事
- `/detail` 沒有參數（`parseShowSeason`），有任何參數都是 `invalid-usage`；mention 不看。指令名字是 `detail`，`Command` 叫 `show-season`（說的是做什麼，不是指令怎麼拼）

## domain model

| 類型 | 名稱 | 說明 | 狀態 |
|---|---|---|---|
| Value Object | `Matcher` | `keyword`（包含）/ `exact`（完全相等）/ `regex`；`match` 回傳 named groups | 已完成 |
| Type | `Command` | `PlainCommand`（`register{name?}` / `cancel{name?}` / `show-roster` / `ping`）與 `SlashCommand`（`open-season{startDate, count}` / `add-season-members{mentionedUserIds}` / `pause{date?}` / `resume{date?}` / `show-season` / `invalid-usage{command}`）的聯集 | 實作中（缺 `show-roster` 與其他季租指令） |
| Domain Service | `CommandParser` | `parse(text, mentionedUserIds = []): Command \| null`；`/` 開頭交給 `SlashCommandParser`（連同 `mentionedUserIds`） | 實作中（已有 `+1` / `-1`、`ping`） |
| Domain Service | `SlashCommandParser` | 斜線指令的統一路徑：`isSlashCommand(text)`、`parse(text, mentionedUserIds = []): SlashCommand \| null` | 實作中（已有 `/season`、`/add`、`/pause`、`/resume`、`/detail`） |

### `Matcher`（`domain/matcher.ts`）

- 只能用 factory 建立：`Matcher.keyword(value)`、`Matcher.exact(value)`、`Matcher.regex(re)`
- keyword / exact 的值在建立時 trim，空白字串丟 `Value cannot be empty`。驗證在 factory 做，因為 `ValueObject` 會 freeze props，建立後不能再改
- `matches(text)` 先 trim 訊息頭尾再比對，中間的空白照算（`打 球` ≠ `打球`）
- 區分大小寫；要忽略大小寫就用 `Matcher.regex(/.../i)`
- regex 存成 `pattern` + `flags` 字串，不存 `RegExp`：`ValueObject.equals` 用 `JSON.stringify` 比較，`RegExp` 會被序列化成 `{}`
- 不覆寫 `equals`，沿用 `ValueObject` 的版本（kind 不同就不相等）
- `match(text)`：命中回傳 regex 的 named groups，沒命中回 `null`；keyword / exact 命中回 `{}`。沒參與比對的可選群組（值為 `undefined`）不會出現在結果裡
- `matches(text)` 就是 `match(text) !== null`，比對邏輯只寫在 `match`

### `CommandParser`（`domain/command-parser.ts`）

- 表驅動：`Command['type']` → `Matcher[]`，依序比對，第一個命中的生效
- regex 用 named group `name` 取名字，有值就放進 `Command`，沒有就只回 `{ type }`
- 新增指令 = 在表裡加一行（例如 `'show-roster': [Matcher.exact('名單')]`）

### `SlashCommandParser`（`domain/slash-command-parser.ts`）

- 流程：NFKC 正規化 → 用空白切出名字與參數 → 用名字查 `ARGS_PARSERS` → 交給該指令的 `ArgsParser`
- `ArgsParser` 是 `(args: string[], mentionedUserIds: string[]) => SlashCommand | null`（用不到 mention 的指令忽略第二個參數），回 `null` 代表參數不對，由 `SlashCommandParser` 統一轉成 `invalid-usage`
- 新增斜線指令 = `SlashCommandName` 加一個名字、`ARGS_PARSERS` 加一行（表用 `satisfies Record<SlashCommandName, ArgsParser>`，漏了會編譯失敗）
- 查表用 `Object.hasOwn`，`/toString`、`/constructor` 不會誤中物件原型上的 key
- 不用 `Matcher`：斜線指令是「名字 + 參數列」，切開後各自驗證比一條 regex 好讀，也才分得出「不認得」和「參數不對」

## application 與 module

| 檔案 | 說明 |
|---|---|
| `application/parse-command/parse-command.input.ts` | `ParseCommandInput.of(text, mentionedUserIds = [])`：use case 的輸入，只帶資料不放邏輯 |
| `application/command.dto.ts` | `CommandDto`：對外的指令形狀，和 domain 的 `Command` 分開宣告 |
| `application/parse-command/parse-command.use-case.ts` | `ParseCommandUseCase`（`implements UseCase`）：`execute(input) → CommandDto \| null`，直接回傳 `CommandParser.parse(text, mentionedUserIds)` 的結果 |
| `conversation.module.ts` | providers / exports 只有 `ParseCommandUseCase`，domain 不對外 |

## 進度

1. ~~`Matcher`~~（含 `match`）
2. `Command` 型別（已有 `register`、`cancel`、`ping`；缺 `show-roster`）
3. `CommandParser`（已有 `+1` / `-1`，含全形與 `null` 案例；`ping` 不分大小寫、要完全相等；缺 `名單`）
4. ~~application：`ParseCommandUseCase` + `CommandDto`，由 `ConversationModule` export~~
5. ~~`line` 的 `HandleIncomingMessageUseCase` 改用它~~（`+1` / `-1`、`ping` 都已接上，`line` 不再寫死 `ping`）
6. 斜線指令：~~`SlashCommandParser` 與 `/season`~~、~~`/add`（`ParseCommandInput.of(text, mentionedUserIds)`）~~、~~`/pause`~~、~~`/resume`~~（`line` 都已接上）、~~`/detail`~~（`line` 還沒接）

（曾做過固定文字回覆的 `ReplyRule`，因為回覆全部是動態的而移除，見 git history。）

## 被誰呼叫

- 對外只有 `ConversationModule` export 的 `ParseCommandUseCase`：`execute(ParseCommandInput) → CommandDto | null`
- `line` 透過自己的 port `MessageInterpreter` 呼叫它：實作是 `line/infrastructure/conversation-message-interpreter.ts`，回傳 `line` 的 `LineCommand`
- `Command` → `CommandDto` 沒有轉換函式：形狀一樣時直接回傳，由 TypeScript 檢查相容；不一樣時編譯失敗，再補轉換
- 不認識 `line` 和 `attendance`，只回傳 `CommandDto`

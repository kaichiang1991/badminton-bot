# conversation context

解析群組訊息：判斷一則文字訊息是**指令**，還是**一般聊天（忽略）**。

**狀態：實作中**（已完成 `Matcher`，其餘見下方「進度」）

## 職責

- 解析指令（`+1`、`-1`、`名單`、`ping`），回傳 `Command`；不是指令就回 `null`
- 沒有狀態、沒有 repository，全部放在 domain 層

不負責：執行指令與查資料（屬於 `attendance`），組回覆文字與送出回覆（屬於 `line`）。

**沒有固定文字的自動回覆**：bot 的回覆都需要查資料（動態），所以一律走 `Command`，由 `line/application` 呼叫對應的 use case 後組出回覆文字。新增一種回覆 = 新增一個 `Command` variant。

## 指令格式

`+` / `-` 和數字 `1` 都接受半形與全形（`+1`、`＋1`、`＋１`、`+１`）。

| 訊息 | 意思 | `Command` |
|---|---|---|
| `+1` | 自己報名本週 | `register` |
| `+1 小明` / `小明 +1` / `小明+1` | 幫小明報名 | `register{guestName}` |
| `-1` / `-1 小明` / `小明 -1` / `小明-1` | 取消 | `cancel{guestName?}` |
| `請假` / `請假 小明` | 同 `-1`（個人請假；整團停打是 `/pause`） | `cancel{guestName?}` |
| `名單` | 列出本週名單 | `show-roster` |
| `ping` | 測試 bot 是否正常，回 `pong` | `ping` |

- 名字在後：和 `+1` 之間**要有空白**（`+1小明`、`+10` 回 `null`），避免把 `+10` 當成幫「0」報名
- 名字在前：空白可有可無，名字本身不能有空白（`今天 好累 +1` 回 `null`），避免把句子當成名字
- 訊息頭尾、名字前後的空白都會去掉
- 已知誤判：`1+1`、`B-1` 會被當成指令（名字在前沒有限制開頭字元）

## domain model

| 類型 | 名稱 | 說明 | 狀態 |
|---|---|---|---|
| Value Object | `Matcher` | `keyword`（包含）/ `exact`（完全相等）/ `regex`；`match` 回傳 named groups | 已完成 |
| Type | `Command` | `register{guestName?}` / `cancel{guestName?}` / `show-roster` / `ping` | 實作中（已有 `register`、`cancel`、`ping`） |
| Domain Service | `CommandParser` | `parse(text): Command \| null` | 實作中（已有 `+1` / `-1`、`ping`） |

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
- regex 用 named group `guestName` 取名字，有值就放進 `Command`，沒有就只回 `{ type }`
- 新增指令 = 在表裡加一行（例如 `'show-roster': [Matcher.exact('名單')]`）

## application 與 module

| 檔案 | 說明 |
|---|---|
| `application/parse-command.input.ts` | `ParseCommandInput.of(text)`：use case 的輸入，只帶資料不放邏輯 |
| `application/command.dto.ts` | `CommandDto`：對外的指令形狀，和 domain 的 `Command` 分開宣告 |
| `application/parse-command.use-case.ts` | `ParseCommandUseCase`（`implements UseCase`）：`execute(input) → CommandDto \| null`，直接回傳 `CommandParser.parse` 的結果 |
| `conversation.module.ts` | providers / exports 只有 `ParseCommandUseCase`，domain 不對外 |

## 進度

1. ~~`Matcher`~~（含 `match`）
2. `Command` 型別（已有 `register`、`cancel`、`ping`；缺 `show-roster`）
3. `CommandParser`（已有 `+1` / `-1`，含全形與 `null` 案例；`ping` 不分大小寫、要完全相等；缺 `名單`）
4. ~~application：`ParseCommandUseCase` + `CommandDto`，由 `ConversationModule` export~~
5. ~~`line` 的 `HandleIncomingMessageUseCase` 改用它~~（`+1` / `-1`、`ping` 都已接上，`line` 不再寫死 `ping`）

（曾做過固定文字回覆的 `ReplyRule`，因為回覆全部是動態的而移除，見 git history。）

## 被誰呼叫

- 對外只有 `ConversationModule` export 的 `ParseCommandUseCase`：`execute(ParseCommandInput) → CommandDto | null`
- `line` 透過自己的 port `MessageInterpreter` 呼叫它：實作是 `line/infrastructure/conversation-message-interpreter.ts`，回傳 `line` 的 `LineCommand`
- `Command` → `CommandDto` 沒有轉換函式：形狀一樣時直接回傳，由 TypeScript 檢查相容；不一樣時編譯失敗，再補轉換
- 不認識 `line` 和 `attendance`，只回傳 `CommandDto`

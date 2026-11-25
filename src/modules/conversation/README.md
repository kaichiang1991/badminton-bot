# conversation context

篩選群組訊息：判斷一則文字訊息是**指令**、**命中自動回覆規則**，還是**一般聊天（忽略）**。

**狀態：實作中**（已完成 `Matcher`、`ReplyRule`，其餘見下方「進度」）

## 職責

- 解析指令（`+1`、`-1`、`名單`）
- 比對寫死在程式的自動回覆規則（改規則要重新部署）
- 沒有狀態、沒有 repository，全部放在 domain 層

不負責：執行指令（屬於 `attendance`），以及送出回覆（屬於 `line`）。

## 指令格式

半形、全形的 `+` / `-` 都接受。

| 訊息 | 意思 |
|---|---|
| `+1` | 自己報名本週 |
| `+1 小明` | 幫小明報名（數字和名字之間要有空白） |
| `-1` / `-1 小明` | 取消 |
| `名單` | 列出本週名單 |

## domain model

| 類型 | 名稱 | 說明 | 狀態 |
|---|---|---|---|
| Value Object | `Matcher` | `keyword`（包含）/ `exact`（完全相等）/ `regex` | 已完成 |
| Value Object | `ReplyRule` | `Matcher` 加上回覆文字 | 已完成 |
| 常數 | `REPLY_RULES` | 規則清單，由上往下比對，第一條命中的生效 | 未做 |
| Type | `Command` | `register{guestName?}` / `cancel{guestName?}` / `show-roster` | 未做 |
| Type | `Classification` | `command` / `reply` / `ignored` | 未做 |
| Domain Service | `MessageClassifier` | `classify(text)`，判斷順序：指令 → 規則 → 忽略 | 未做 |

### `Matcher`（`domain/matcher.ts`）

- 只能用 factory 建立：`Matcher.keyword(value)`、`Matcher.exact(value)`、`Matcher.regex(re)`
- keyword / exact 的值在建立時 trim，空白字串丟 `Value cannot be empty`。驗證在 factory 做，因為 `ValueObject` 會 freeze props，建立後不能再改
- `matches(text)` 先 trim 訊息頭尾再比對，中間的空白照算（`打 球` ≠ `打球`）
- 區分大小寫；要忽略大小寫就用 `Matcher.regex(/.../i)`
- regex 存成 `pattern` + `flags` 字串，不存 `RegExp`：`ValueObject.equals` 用 `JSON.stringify` 比較，`RegExp` 會被序列化成 `{}`
- 不覆寫 `equals`，沿用 `ValueObject` 的版本（kind 不同就不相等）

### `ReplyRule`（`domain/reply-rule.ts`）

- 只能用 factory 建立：`ReplyRule.of(matcher, reply)`
- 回覆文字是寫死的固定字串，只處理「固定問題 → 固定答案」；需要查資料的回覆（如 `名單`）走 `Command`
- `reply` 在建立時去掉頭尾空白，中間的空白與換行保留；空白字串丟 `Value cannot be empty`
- `replyTo(text)`：`matcher` 命中就回傳 `reply`，沒命中回傳 `null`
- 不覆寫 `equals`：`matcher` 和 `reply` 都相同才相等（`JSON.stringify` 會把 `Matcher` 序列化成它的 props）

```ts
const rule = ReplyRule.of(Matcher.exact('ping'), 'pong');
rule.replyTo(' ping '); // 'pong'
rule.replyTo('hello');  // null
```

## 進度

1. ~~`Matcher`~~
2. ~~`ReplyRule`~~ + `REPLY_RULES`（常數清單未做）
3. `Command` 與指令解析
4. `MessageClassifier`
5. application：`ClassifyMessageUseCase` + DTO，由 `ConversationModule` export（`line` 不能 import 其他 context 的 domain）
6. `line` 的 `HandleIncomingMessageUseCase` 改用它，拿掉 `ping`

## 被誰呼叫

- `line/application` 的 `HandleIncomingMessageUseCase` 呼叫 `MessageClassifier.classify(text)`，依結果決定要轉給 `attendance`、直接回覆，還是忽略
- 不認識 `attendance`，只回傳 `Command`

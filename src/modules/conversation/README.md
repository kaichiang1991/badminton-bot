# conversation context

解析群組訊息：判斷一則文字訊息是**指令**，還是**一般聊天（忽略）**。

**狀態：實作中**（已完成 `Matcher`，其餘見下方「進度」）

## 職責

- 解析指令（`+1`、`-1`、`名單`、`ping`），回傳 `Command`；不是指令就回 `null`
- 沒有狀態、沒有 repository，全部放在 domain 層

不負責：執行指令與查資料（屬於 `attendance`），組回覆文字與送出回覆（屬於 `line`）。

**沒有固定文字的自動回覆**：bot 的回覆都需要查資料（動態），所以一律走 `Command`，由 `line/application` 呼叫對應的 use case 後組出回覆文字。新增一種回覆 = 新增一個 `Command` variant。

## 指令格式

半形、全形的 `+` / `-` 都接受。

| 訊息 | 意思 | `Command` |
|---|---|---|
| `+1` | 自己報名本週 | `register` |
| `+1 小明` | 幫小明報名（數字和名字之間要有空白） | `register{guestName}` |
| `-1` / `-1 小明` | 取消 | `cancel{guestName?}` |
| `名單` | 列出本週名單 | `show-roster` |
| `ping` | 測試 bot 是否正常，回 `pong` | `ping` |

## domain model

| 類型 | 名稱 | 說明 | 狀態 |
|---|---|---|---|
| Value Object | `Matcher` | `keyword`（包含）/ `exact`（完全相等）/ `regex` | 已完成（`CommandParser` 用不到就刪） |
| Type | `Command` | `register{guestName?}` / `cancel{guestName?}` / `show-roster` / `ping` | 未做 |
| Domain Service | `CommandParser` | `parse(text): Command \| null` | 未做 |

### `Matcher`（`domain/matcher.ts`）

- 只能用 factory 建立：`Matcher.keyword(value)`、`Matcher.exact(value)`、`Matcher.regex(re)`
- keyword / exact 的值在建立時 trim，空白字串丟 `Value cannot be empty`。驗證在 factory 做，因為 `ValueObject` 會 freeze props，建立後不能再改
- `matches(text)` 先 trim 訊息頭尾再比對，中間的空白照算（`打 球` ≠ `打球`）
- 區分大小寫；要忽略大小寫就用 `Matcher.regex(/.../i)`
- regex 存成 `pattern` + `flags` 字串，不存 `RegExp`：`ValueObject.equals` 用 `JSON.stringify` 比較，`RegExp` 會被序列化成 `{}`
- 不覆寫 `equals`，沿用 `ValueObject` 的版本（kind 不同就不相等）
- 只回傳 boolean，取不出 `+1 小明` 的名字；寫 `CommandParser` 時若只有 regex + capture group 用得上，就刪掉 `Matcher`

## 進度

1. ~~`Matcher`~~
2. `Command` 型別
3. `CommandParser`
4. application：`ParseCommandUseCase` + DTO，由 `ConversationModule` export（`line` 不能 import 其他 context 的 domain）
5. `line` 的 `HandleIncomingMessageUseCase` 改用它，拿掉寫死的 `ping`

（曾做過固定文字回覆的 `ReplyRule`，因為回覆全部是動態的而移除，見 git history。）

## 被誰呼叫

- `line/application` 的 `HandleIncomingMessageUseCase` 呼叫它解析訊息：拿到 `Command` 就轉給 `attendance` 並組回覆，`null` 就忽略
- 不認識 `attendance`，只回傳 `Command`

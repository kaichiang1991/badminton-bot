# conversation context

篩選群組訊息：判斷一則文字訊息是**指令**、**命中自動回覆規則**，還是**一般聊天（忽略）**。

**狀態：尚未實作**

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

## 預計的 domain model

| 類型 | 名稱 | 說明 |
|---|---|---|
| Value Object | `Matcher` | `keyword`（包含）/ `exact`（完全相等）/ `regex` |
| Value Object | `ReplyRule` | `Matcher` 加上回覆文字 |
| 常數 | `REPLY_RULES` | 規則清單，由上往下比對，第一條命中的生效 |
| Type | `Command` | `register{guestName?}` / `cancel{guestName?}` / `show-roster` |
| Type | `Classification` | `command` / `reply` / `ignored` |
| Domain Service | `MessageClassifier` | `classify(text)`，判斷順序：指令 → 規則 → 忽略 |

## 被誰呼叫

- `line/application` 的 `HandleIncomingMessageUseCase` 呼叫 `MessageClassifier.classify(text)`，依結果決定要轉給 `attendance`、直接回覆，還是忽略
- 不認識 `attendance`，只回傳 `Command`

# line context

LINE 平台的入口與 adapter（Anti-Corruption Layer）。**這裡不放業務邏輯**。

**狀態：已實作 webhook 到 reply 的整條流程。** 文字訊息經 `MessageInterpreter` 解析成 `LineCommand` 後，由 `handleCommand` 用 `switch` 分派（`LineCommand` 新增種類卻沒處理時編譯會失敗）：

- `ping`：回 `pong`
- `+1` / `+1 小明`：**已接到 `attendance`**，真的記錄報名，回覆用報名結果組出來（見下方「`+1` 的流程」）；季租暫停的週回「這週暫停」
- `-1` / `-1 小明`：**已接到 `attendance`**，真的取消報名，回覆用取消結果組出來（見下方「`-1` 的流程」）；季租暫停的週回「這週暫停」
- 斜線指令參數不對（`invalid-usage`，例如 `/season abc`）：回該指令的用法（`USAGE_REPLIES`）
- `/season 2026/12/2 12`（`open-season`）：**已接到 `attendance`**，經 `SeasonManager` port 開季並回結果（見下方「`/season` 的流程」）

另有進群招呼（程式裡標了 `TODO`）。

`+1`、`-1`、`/season` 目前只有單元測試與 e2e 驗證過，**還沒接測試用官方帳號實測**（`+1` 第一次會真的打群組成員 profile API）。

## 職責

- `POST /webhook` 接收 LINE 事件
- 驗簽：`x-line-signature` = Base64(HMAC-SHA256(channel secret, 原始 body))，從 `req.rawBody` 取，用 `crypto.timingSafeEqual` 比對，失敗回 401
- 處理完才回 200，處理流程要保持輕量（見下方「設計決定」）
- 用 `webhookEventId` 去重（LINE 可能重送）
- 把 LINE 的 JSON 轉成內部事件，再轉給各 context
- 送出回覆：優先用 reply（免費），只有真的要主動通知時才用 push（按收件人數計費，尚未實作）

## 檔案

| 層 | 檔案 | 說明 |
|---|---|---|
| — | `line.config.ts` | `registerAs('line')` 讀 `LINE_CHANNEL_SECRET`、`LINE_CHANNEL_ACCESS_TOKEN`，缺值時啟動失敗 |
| — | `line.module.ts` | 把 port 綁到實作；import `ConversationModule`、`AttendanceModule` |
| presentation | `line-webhook.controller.ts` | `POST /webhook`，依序把事件交給 use case |
| presentation | `line-signature.guard.ts` | 驗簽（`verifySignature` 純函式 + guard） |
| presentation | `line-webhook.dto.ts` | LINE webhook body 的型別，只定義用得到的欄位 |
| presentation | `line-webhook.mapper.ts` | `toInboundEvents()`：LINE JSON → `InboundEvent` |
| application | `inbound-event.ts` | 內部事件：`text-message` / `bot-joined` / `bot-left` |
| application | `ports/message-sender.ts` | port：`reply(replyToken, text)` |
| application | `ports/processed-event-store.ts` | port：`markIfNew(eventId)`，檢查與記錄必須是原子操作 |
| application | `ports/message-interpreter.ts` | port：`interpret(text)` → `LineCommand \| null` |
| application | `line-command.ts` | line 自己的指令型別（不直接用 conversation 的 `CommandDto`） |
| application | `handle-incoming-message/handle-incoming-message.use-case.ts` | 去重後分派，唯一協調其他 context 的地方（透過 port：`MessageInterpreter`、`AttendanceRegistrar`、`MemberProfileFetcher`） |
| infrastructure | `line-messaging.client.ts` | `MessageSender` 實作，直接用 `fetch` 打 reply API（不用 `@line/bot-sdk`） |
| infrastructure | `in-memory-processed-event.store.ts` | `ProcessedEventStore` 實作，記最近 5,000 筆 |
| infrastructure | `conversation-message-interpreter.ts` | `MessageInterpreter` 實作：呼叫 conversation 的 `ParseCommandUseCase`，回傳 `LineCommand`（形狀和 `CommandDto` 一樣時直接回傳，不一樣時才寫轉換） |
| application | `ports/attendance-registrar.ts` | port：`findPlayerName`、`registerSelf`、`registerProxy`（本人 / 代報），回傳 line 自己的 `RegistrationOutcome`（`registered` / `already-registered`、`playerName`、`position`、`playDate`、`roster`）；`cancelSelf`、`cancelProxy`，回傳 `CancellationOutcome`（`canceled` / `not-registered`、`playerName`（本人找不到 Player 時是 `null`）、`playDate`、`roster`）。兩種 outcome 都是用 `status` 分辨的 union，另有 `paused`（只有 `playDate`、`roster: []`，沒有名字） |
| application | `ports/member-profile-fetcher.ts` | port：`fetchDisplayName(groupId, userId)`，取群組成員在 LINE 的名字 |
| infrastructure | `attendance-registrar.adapter.ts` | `AttendanceRegistrar` 實作：呼叫 attendance 的 `FindPlayerByLineUserUseCase`、`RegisterAttendanceUseCase`、`CancelAttendanceUseCase`（參數與結果形狀一樣，直接把 `p` 傳進 input factory、結果直接回傳） |
| infrastructure | `member-profile-fetcher.adapter.ts` | `MemberProfileFetcher` 實作：`GET /v2/bot/group/{groupId}/member/{userId}`（不算訊息額度）；非 2xx 丟 `LineApiError`，沒有 `displayName` 丟錯 |
| application | `ports/season-manager.ts` | port：`openSeason({ groupId, startDate, count, now })`，回傳 line 自己的 `SeasonOpeningOutcome`（`opened` 帶 `firstDate`、`count`；或 `season-exists`）。之後 `/add`、`/pause`、`/resume`、`/detail` 也放這裡 |
| infrastructure | `season-manager.adapter.ts` | `SeasonManager` 實作：呼叫 attendance 的 `OpenSeasonUseCase`（參數與結果形狀一樣，直接轉傳） |

port 用 `abstract class` 而不是 `interface`：interface 編譯後消失，abstract class 可以直接當 Nest 的 DI token。

**其他 context 也用 port 接**：`line/application` 不 import 任何其他 context，需要什麼就在 `ports/` 定義；實作放在 `infrastructure/`，由它呼叫其他 context 的 use case。`line` 裡只有 `infrastructure/` 的 adapter 和 `line.module.ts` 認識其他 context。

## mapper 忽略的事件

- 不是群組來源（一對一聊天、room）
- `mode: 'standby'`（bot 沒有控制權）
- 非文字訊息（貼圖、圖片…）
- 不認得的事件類型（`follow`、`memberJoined`…），需要時再加

群組訊息的 `userId` 在使用者沒同意時不存在，轉成 `null`；本人 `+1` / `-1` 遇到時回 `MISSING_USER_ID_REPLY`，不報名也不取消（代報不受影響）。

## `+1` 的流程

`HandleIncomingMessageUseCase.register`，`now` 一律用 `event.occurredAt`（使用者送出訊息的時間，測試也不用 mock 時鐘）：

```
有 name？
├─ 有（代報）→ AttendanceRegistrar.registerProxy，不需要 userId、不打 LINE API
└─ 沒有（本人）
    ├─ userId 是 null → 回 MISSING_USER_ID_REPLY，結束
    └─ findPlayerName 找得到 → 用存好的名字
       找不到 → MemberProfileFetcher.fetchDisplayName 問 LINE
       → AttendanceRegistrar.registerSelf
```

- 代報放在 `userId` 檢查之前：沒同意提供資料的人還是可以幫朋友代報。
- 先 `findPlayerName` 再打 LINE API：只有第一次報名才需要一次額外的網路呼叫。
- 回覆由 `registrationReply` 組出來，內容是「報名的那一場的打球日」加上「整場名單」（依報名時間排序）：

  ```
  2026/11/25
  1. 小明
  2. 阿華
  ```

  - 日期來自 `RegistrationOutcome.playDate`（`YYYY-MM-DD`，由 `attendance` 算好），`line` 只負責換成 `YYYY/MM/DD`。
  - 名單來自 `RegistrationOutcome.roster`（名字陣列，`attendance` 已排好順序），編號是陣列位置 + 1。`position` 目前沒有用在回覆上。
  - `already-registered` 會在前面多一行 `小明 已經在名單上囉！`。重複報名不是錯誤，不用 try/catch。
  - `paused`（這週被季租暫停）只回一行 `2026/11/25 這週暫停`，沒有名單。要先判斷它，TypeScript 才會把 outcome 收窄成有 `playerName` 的形狀。
- 已知：暫停週遇到第一次 `+1` 的人，`findPlayerName` 找不到還是會打一次 profile API（`attendance` 不會建立 Player，只是多一次呼叫）。
- profile API 失敗時不在 use case 裡接：錯誤往外丟，controller 記 log 並回 200，使用者不會收到回覆（事件已記為處理過，重送也不會再試）。

## `-1` 的流程

`HandleIncomingMessageUseCase.cancel`，`now` 一樣用 `event.occurredAt`：

```
有 name？
├─ 有（代報）→ AttendanceRegistrar.cancelProxy，不需要 userId
└─ 沒有（本人）
    ├─ userId 是 null → 回 MISSING_USER_ID_REPLY，結束
    └─ AttendanceRegistrar.cancelSelf
```

- 跟 `+1` 一樣，代報放在 `userId` 檢查之前。
- 本人取消**不打 LINE profile API、不查 `findPlayerName`**：取消不會建立 Player，不需要名字；找不到 Player 就是沒報名。
- 回覆由 `cancellationReply` 組出來，日期與名單的格式跟 `+1` 共用 `formatRoster`，名單是取消後的整場名單：
  - `canceled`：只回名單（跟 `registered` 一樣不加前綴）
  - `not-registered`：前面多一行 `小明 不在名單上！`；本人且找不到 Player 時 `playerName` 是 `null`，改成 `你不在名單上！`
  - 沒報名不是錯誤，不用 try/catch（`attendance` 已經把 `NotRegisteredError` 轉成結果）。
  - `paused`（這週被季租暫停）：跟 `+1` 一樣只回一行 `2026/11/25 這週暫停`；不認識的人也是回這句，不是 `你不在名單上！`
- `-1` 也會開場（`attendance` 的 `CurrentSessionResolver`）：這週還沒開場時，季租成員會先被自動報名，名單是他們；沒有季時名單是空的，回覆只有日期那一行。

## `/season` 的流程

`HandleIncomingMessageUseCase.openSeason`，`now` 一樣用 `event.occurredAt`：

- 指令的格式由 `conversation` 驗過才會到這裡（起始日是存在的日期、次數 1～30）；格式不對走 `invalid-usage`，回 `USAGE_REPLIES` 的用法。
- 不需要 `userId`、不打 LINE profile API：群組裡任何人都能開季，也不記錄是誰開的。
- 回覆由 `SeasonOpeningOutcome` 組出來：
  - `opened`：

    ```
    季租已開
    2026/12/02開始，共12週
    ```

    日期和次數用結果裡的 `firstDate`、`count`，不是指令的參數：起始日不是打球日時，第一場會往後移到打球日。日期格式跟其他回覆共用 `formatPlayDate`。不列最後一場（要看用 `/detail`）。
  - `season-exists`：`當前季租未結束`。這個群組已經有目前這一季（進行中或還沒開始），已有一季不是錯誤，不用 try/catch。

## 設計決定

- **處理完才回應**：Cloud Run 以要求計費，回應送出後 CPU 會被限速，不能先回 200 再在背景處理。reply 只是一個 HTTP 呼叫，夠快。
- **依序處理**：保留同一批事件的順序（例如同一人先 `+1` 再 `-1`）。
- **at-most-once**：先記下 eventId 再處理。處理失敗時，LINE 重送也不會再處理——寧可漏回一次，也不要重複報名。
- **單一事件失敗仍回 200**：只記 eventId 和事件種類到 log，不記使用者訊息內容。
- **去重目前在記憶體**：Cloud Run 縮到 0 或重啟就清空。目前最多 1 個 instance，大部分重送都擋得住；接 Postgres 時只要改 `line.module.ts` 的綁定。

## 事件怎麼分派

| 內部事件 | 現在 | 之後轉給 |
|---|---|---|
| `bot-joined` | 回招呼語 | `group` 的 use case |
| `bot-left` | 不做事（沒有 replyToken） | `group` 的 use case |
| `text-message` | 經 `MessageInterpreter` 解析：`ping` 回 `pong`；`+1` / `-1` 交給 `attendance` 報名 / 取消並回結果；不是指令就忽略 | `名單` 也交給 `attendance` 並組回覆 |

完整流程見 `docs/domain.md` §6。

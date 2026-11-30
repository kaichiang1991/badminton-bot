# line context

LINE 平台的入口與 adapter（Anti-Corruption Layer）。**這裡不放業務邏輯**。

**狀態：已實作 webhook 到 reply 的整條流程。** 文字訊息經 `MessageInterpreter` 解析成 `LineCommand` 後，由 `handleCommand` 用 `switch` 分派（`LineCommand` 新增種類卻沒處理時編譯會失敗）：

- `ping`：回 `pong`
- `+1` / `+1 小明`：**已接到 `attendance`**，真的記錄報名，回覆用報名結果組出來（見下方「`+1` 的流程」）；季租暫停的週回「這週暫停」
- `-1` / `-1 小明`：**已接到 `attendance`**，真的取消報名，回覆用取消結果組出來（見下方「`-1` 的流程」）；季租暫停的週回「這週暫停」
- 斜線指令參數不對（`invalid-usage`，例如 `/season abc`、沒有 mention 到人的 `/add`）：回該指令的用法（`USAGE_REPLIES`）
- `/season 2026/12/2 12`（`open-season`）：**已接到 `attendance`**，經 `SeasonManager` port 開季並回結果（見下方「`/season` 的流程」）
- `/add @A @B`（`add-season-members`）：**已接到 `attendance`**，逐人查名字後經 `SeasonManager` port 加入季租並回結果（見下方「`/add` 的流程」）
- `/pause` / `/pause 2026/12/30`（`pause`）：**已接到 `attendance`**，經 `SeasonManager` port 暫停那一週並回結果（見下方「`/pause` 的流程」）
- `/resume` / `/resume 2026/12/30`（`resume`）：**已接到 `attendance`**，經 `SeasonManager` port 取消那一週的暫停並回結果（見下方「`/resume` 的流程」）
- `/detail`（`show-season`）：**已接到 `attendance`**，經 `SeasonManager` port 查目前這一季並回期間、剩餘次數、暫停日期、成員（見下方「`/detail` 的流程」）

另有進群招呼（程式裡標了 `TODO`）。

`+1`、`-1`、`/season`、`/add`、`/pause`、`/resume` 已在 2026-11-29 用測試用官方帳號在 Cloud Run 上實測過（見 `docs/project-context.md` §7）。`/detail` 目前只有單元測試與 e2e 驗證過，**還沒實測**。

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
| presentation | `line-webhook.dto.ts` | LINE webhook body 的型別，只定義用得到的欄位；文字訊息的 `mention.mentionees` 是 `LineUserMentionee`（`userId?`、`isSelf?`）或 `LineAllMentionee`（`@All`） |
| presentation | `line-webhook.mapper.ts` | `toInboundEvents()`：LINE JSON → `InboundEvent`；mention 轉成 `mentionedUserIds`（見下方「mention」） |
| application | `inbound-event.ts` | 內部事件：`text-message`（含 `mentionedUserIds`）/ `bot-joined` / `bot-left` |
| application | `ports/message-sender.ts` | port：`reply(replyToken, text)` |
| application | `ports/processed-event-store.ts` | port：`markIfNew(eventId)`，檢查與記錄必須是原子操作 |
| application | `ports/message-interpreter.ts` | port：`interpret(text, mentionedUserIds)` → `LineCommand \| null` |
| application | `line-command.ts` | line 自己的指令型別（不直接用 conversation 的 `CommandDto`） |
| application | `handle-incoming-message/handle-incoming-message.use-case.ts` | 去重後分派，唯一協調其他 context 的地方（透過 port：`MessageInterpreter`、`AttendanceRegistrar`、`MemberProfileFetcher`、`SeasonManager`） |
| infrastructure | `line-messaging.client.ts` | `MessageSender` 實作，直接用 `fetch` 打 reply API（不用 `@line/bot-sdk`） |
| infrastructure | `in-memory-processed-event.store.ts` | `ProcessedEventStore` 實作，記最近 5,000 筆 |
| infrastructure | `conversation-message-interpreter.ts` | `MessageInterpreter` 實作：呼叫 conversation 的 `ParseCommandUseCase`，回傳 `LineCommand`（形狀和 `CommandDto` 一樣時直接回傳，不一樣時才寫轉換）；mention 的規則（沒人被 mention 是用法錯誤、去重）都在 conversation，這裡不重複判斷 |
| application | `ports/attendance-registrar.ts` | port：`findPlayerName`、`registerSelf`、`registerProxy`（本人 / 代報），回傳 line 自己的 `RegistrationOutcome`（`registered` / `already-registered`、`playerName`、`position`、`playDate`、`roster`）；`cancelSelf`、`cancelProxy`，回傳 `CancellationOutcome`（`canceled` / `not-registered`、`playerName`（本人找不到 Player 時是 `null`）、`playDate`、`roster`）。兩種 outcome 都是用 `status` 分辨的 union，另有 `paused`（只有 `playDate`、`roster: []`，沒有名字） |
| application | `ports/member-profile-fetcher.ts` | port：`fetchDisplayName(groupId, userId)`，取群組成員在 LINE 的名字 |
| infrastructure | `attendance-registrar.adapter.ts` | `AttendanceRegistrar` 實作：呼叫 attendance 的 `FindPlayerByLineUserUseCase`、`RegisterAttendanceUseCase`、`CancelAttendanceUseCase`（參數與結果形狀一樣，直接把 `p` 傳進 input factory、結果直接回傳） |
| infrastructure | `member-profile-fetcher.adapter.ts` | `MemberProfileFetcher` 實作：`GET /v2/bot/group/{groupId}/member/{userId}`（不算訊息額度）；非 2xx 丟 `LineApiError`，沒有 `displayName` 丟錯 |
| application | `ports/season-manager.ts` | port：`openSeason({ groupId, startDate, count, now })`，回傳 line 自己的 `SeasonOpeningOutcome`（`opened` 帶 `firstDate`、`count`；或 `season-exists`）；`addMembers({ groupId, members, now })`，`members` 是 `{ lineUserId, displayName }[]`，回傳 `SeasonMembersAddingOutcome`（`added` 帶 `added`、`alreadyMembers` 兩份名字清單；或 `no-season`）；`pauseSession({ groupId, date, now })`（`date` 是 `null` 代表目前場次那週），回傳 `SeasonPausingOutcome`（`paused` 帶 `playDate`、`lastDate`；或 `no-season` / `not-a-play-day` / `already-paused` / `outside-season` / `already-played`）；`resumeSession({ groupId, date, now })`，回傳 `SeasonResumingOutcome`（`resumed` 帶 `playDate`、`lastDate`；或 `no-season` / `not-a-play-day` / `not-paused` / `already-played`）；`showSeasonDetail({ groupId, now })`，回傳 `GetSeasonDetailOutcome`（`found` 帶 `startDate`、`lastDate`、`pausedDates`、`remainingCount`、`members`；或 `no-season`） |
| infrastructure | `season-manager.adapter.ts` | `SeasonManager` 實作：呼叫 attendance 的 `OpenSeasonUseCase`、`AddSeasonMembersUseCase`、`PauseSessionUseCase`、`ResumeSessionUseCase`、`GetSeasonDetailUseCase`（參數與結果形狀一樣，直接轉傳；`pauseSession` / `resumeSession` 依 `date` 是不是 `null` 選 input 的 `.current` / `.onDate`） |

port 用 `abstract class` 而不是 `interface`：interface 編譯後消失，abstract class 可以直接當 Nest 的 DI token。

**其他 context 也用 port 接**：`line/application` 不 import 任何其他 context，需要什麼就在 `ports/` 定義；實作放在 `infrastructure/`，由它呼叫其他 context 的 use case。`line` 裡只有 `infrastructure/` 的 adapter 和 `line.module.ts` 認識其他 context。

## mapper 忽略的事件

- 不是群組來源（一對一聊天、room）
- `mode: 'standby'`（bot 沒有控制權）
- 非文字訊息（貼圖、圖片…）
- 不認得的事件類型（`follow`、`memberJoined`…），需要時再加

群組訊息的 `userId` 在使用者沒同意時不存在，轉成 `null`；本人 `+1` / `-1` 遇到時回 `MISSING_USER_ID_REPLY`，不報名也不取消（代報不受影響）。

## mention

文字訊息裡的 mention 由 mapper 的 `toMentionedUserIds` 轉成 `TextMessageReceived.mentionedUserIds`（userId 陣列，照 mention 的順序；沒有 mention 是空陣列）。只留「mention 到某個人」：

- `type: 'all'`（`@All`）：濾掉，沒有 userId
- `isSelf: true`（mention 到 bot 自己）：濾掉。用 webhook 給的 `isSelf` 判斷，不必另外查 bot 的 userId
- 沒有 `userId`（那個人沒同意提供個人資料）：濾掉
- 同一個人被 mention 兩次：**不去重**，mapper 只轉形狀；去重在 `conversation`

`index` / `length`（`@名字` 在文字裡的位置）目前沒有用到。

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
- 回覆由 `registrationReply` 組出來，內容是「報名的那一場的打球日」加上「整場名單」（季租成員在前、臨打在後，各自依報名時間排序；沒有季租的週就是報名時間順序）：

  ```
  2026/11/25
  1. 小明
  2. 阿華（臨打）

  請假：大雄, 胖虎
  ```

  - 日期來自 `RegistrationOutcome.playDate`（`YYYY-MM-DD`，由 `attendance` 算好），`line` 只負責換成 `YYYY/MM/DD`。
  - 名單來自 `RegistrationOutcome.roster`（`{ name, walkIn }[]`，`attendance` 已排好順序），編號是陣列位置 + 1。`position` 目前沒有用在回覆上。
  - `walkIn` 的人名字後面加 `（臨打）`：這週有季租、但他不是季租成員。這週沒有季租時 `attendance` 一律回 `false`，所以不會標。
  - `RegistrationOutcome.absentees`（這週請假的季租成員的名字）不是空的時候，名單後空一行再加 `請假：A, B`；沒有人請假就沒有這一段。`-1` 的回覆用同一個 `formatRoster`，格式相同。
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

## `/add` 的流程

`HandleIncomingMessageUseCase.addSeasonMembers`，`now` 一樣用 `event.occurredAt`：

```
mapper：mention → mentionedUserIds（濾掉 bot 自己、@All、沒有 userId 的）
→ MessageInterpreter.interpret(text, mentionedUserIds)
   ├─ 沒有人被 mention → invalid-usage{add} → 回 USAGE_REPLIES.add，結束
   └─ add-season-members{mentionedUserIds}（已去重）
      → 逐人 findDisplayName
          ├─ findPlayerName 找得到 → 用存好的名字
          └─ 找不到 → MemberProfileFetcher.fetchDisplayName；失敗 → 略過這個人
      ├─ 一個人都查不到 → 回「查不到資料：N 人」，不呼叫 attendance
      └─ SeasonManager.addMembers → 組回覆
```

- 加的是**被 mention 的人**，不是發訊息的人：不需要發訊息的人的 `userId`，群組裡任何人都能下。
- 跟 `+1` 一樣先 `findPlayerName` 再打 profile API：已經有 Player 的人不用額外的網路呼叫。
- **profile API 失敗只略過那一個人**（跟本人 `+1` 不同，`+1` 是整個指令沒有回覆）：`findDisplayName` 只接 `fetchDisplayName` 的錯誤；`findPlayerName` 失敗是我們自己的問題，照樣往外丟。
- 逐人查名字是 `Promise.all`，並行打 profile API；傳給 `addMembers` 的順序仍然照 mention 的順序。
- 回覆由 `addSeasonMembersReply` 組出來，三種人各一行，沒有的那一行不顯示：

  ```
  已加入季租：小明、阿華
  已經是成員：小美
  查不到資料：1 人
  ```

  - 名字用 `SeasonMembersAddingOutcome` 回來的（`attendance` 存的名字），不是傳進去的；同一次 `/add` 的人彼此不保證順序。
  - 查不到 profile 的人手上只有 userId，沒有名字可列，只回人數。
  - `no-season`：只回 `目前沒有季租，請先用 /season 開季`，不另外列查不到的人數。
  - 已是成員不是錯誤，不用 try/catch（`attendance` 已經把 `AlreadySeasonMemberError` 轉成結果）。
- 目前場次已開時，新加入的人也會被報名進去（`attendance` 處理）；`/add` 的回覆不列名單。

## `/pause` 的流程

`HandleIncomingMessageUseCase.pauseSession`，`now` 一樣用 `event.occurredAt`：

- 指令的格式由 `conversation` 驗過才會到這裡（沒有參數，或一個存在的日期）；格式不對走 `invalid-usage`，回 `USAGE_REPLIES.pause`。
- `LineCommand` 的 `date` 沒有值時傳 `date: null` 給 `SeasonManager.pauseSession`，代表目前場次那週。
- 不需要 `userId`、不打 LINE profile API：群組裡任何人都能暫停，也不記錄是誰下的。
- 回覆由 `pauseSessionReply` 依 `SeasonPausingOutcome.status` 組出來，日期格式共用 `formatPlayDate`：

  | `status` | 回覆 |
  |---|---|
  | `paused` | `已暫停 2026/12/30`<br>`最後一場順延到 2027/03/03` |
  | `no-season` | `目前沒有季租，請先用 /season 開季`（`NO_SEASON_REPLY`，跟 `/add` 共用） |
  | `not-a-play-day` | `2026/12/31 不是打球日` |
  | `already-paused` | `2026/12/30 已經暫停了` |
  | `outside-season` | `2026/12/30 不在這一季的期間內` |
  | `already-played` | `2026/12/30 已經打過了，不能暫停` |

  - `paused` 的日期用結果裡的 `playDate`，不是指令的參數（沒給日期時指令裡根本沒有日期）。
  - 暫停的週不算季的次數，所以順便回順延後的最後一場。
  - 不能暫停的幾種情況都不是錯誤，不用 try/catch（`attendance` 已經把 `CannotPauseError` 轉成結果）。
- 暫停之後，那一週的 `+1` / `-1` 會回 `2026/12/30 這週暫停`（見上方 `+1`、`-1` 的流程）；場次已開的話名單保留但不再使用，`/pause` 的回覆不提醒已報名的人。
- 暫停錯了用 `/resume` 取消（見下一節）。

## `/resume` 的流程

`HandleIncomingMessageUseCase.resumeSession`，跟 `/pause` 對稱：參數一樣（沒有，或一個日期）、一樣不需要 `userId`、不打 LINE profile API，格式不對回 `USAGE_REPLIES.resume`。

回覆由 `resumeSessionReply` 依 `SeasonResumingOutcome.status` 組出來：

| `status` | 回覆 |
|---|---|
| `resumed` | `已恢復 2026/12/30`<br>`最後一場提前到 2027/02/24` |
| `no-season` | `目前沒有季租，請先用 /season 開季`（`NO_SEASON_REPLY`） |
| `not-a-play-day` | `2026/12/31 不是打球日`（`notPlayDayReply`，跟 `/pause` 共用） |
| `not-paused` | `2026/12/30 沒有暫停` |
| `already-played` | `2026/12/30 已經過了，不能恢復` |

- 恢復之後那一週的 `+1` / `-1` 照常運作；暫停前已經報名的人還在名單上（`attendance` 沒有動場次）。

## `/detail` 的流程

`HandleIncomingMessageUseCase.showSeasonDetail`：沒有參數（多帶參數回 `USAGE_REPLIES.detail`，也就是 `用法：/detail`）、不需要 `userId`、不打 LINE profile API。經 `SeasonManager.showSeasonDetail({ groupId, now })` 查目前這一季；唯讀，不開場、不改季。

回覆由 `showSeasonDetailReply` 組出來，一行一項，用 `\n` 接起來：

```
本季：2026/12/02 ～ 2027/02/24
剩 12 次
暫停：2026/12/30、2027/01/27
成員（2）：阿華、小明
```

- 日期用 `formatPlayDate`；暫停日期照 `attendance` 給的順序（已依日期排好）用 `、` 接起來
- 沒有暫停：不顯示「暫停」那一行
- 沒有成員：最後一行是 `成員：尚無，用 /add 加入`
- `no-season`：回 `NO_SEASON_REPLY`（`目前沒有季租，請先用 /season 開季`）

## 設計決定

- **處理完才回應**：Cloud Run 以要求計費，回應送出後 CPU 會被限速，不能先回 200 再在背景處理。reply 只是一個 HTTP 呼叫，夠快。
- **依序處理**：保留同一批事件的順序（例如同一人先 `+1` 再 `-1`）。
- **at-most-once**：先記下 eventId 再處理。處理失敗時，LINE 重送也不會再處理——寧可漏回一次，也不要重複報名。
- **單一事件失敗仍回 200**：只記 eventId 和事件種類到 log，不記使用者訊息內容。
- **去重只在記憶體，不進 DB**（使用者決定）：重送和原本的事件間隔很短，同一個 instance 的記憶體就擋得住；Cloud Run 最多 1 個 instance，不會有兩台各記各的。擋不到的只有「兩次送達之間 instance 剛好重啟」，後果是同一則指令處理兩次（`+1` 第二次會是 `already-registered`），可以接受。之後 instance 上限調高到 2 以上、或實際看到重複回覆時，再換成 Postgres（`ProcessedEventStore` 的實作，只改 `line.module.ts` 的綁定）。

## 事件怎麼分派

| 內部事件 | 現在 | 之後轉給 |
|---|---|---|
| `bot-joined` | 回招呼語 | `group` 的 use case |
| `bot-left` | 不做事（沒有 replyToken） | `group` 的 use case |
| `text-message` | 經 `MessageInterpreter` 解析：`ping` 回 `pong`；`+1` / `-1` 交給 `attendance` 報名 / 取消並回結果；`/season`、`/add`、`/pause`、`/resume`、`/detail` 交給 `attendance` 開季 / 加成員 / 暫停 / 取消暫停 / 查季並回結果；不是指令就忽略 | `名單` 也交給 `attendance` 並組回覆 |

完整流程見 `docs/domain.md` §6。

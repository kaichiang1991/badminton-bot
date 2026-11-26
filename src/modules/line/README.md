# line context

LINE 平台的入口與 adapter（Anti-Corruption Layer）。**這裡不放業務邏輯**。

**狀態：已實作 webhook 到 reply 的整條流程。** `attendance` 還沒做，所以 use case 暫時只處理：文字訊息經 `MessageInterpreter` 解析成 `LineCommand` 後，`ping` 回 `pong`、`+1` / `-1` 回固定文字（不記錄報名）；進群招呼（程式裡標了 `TODO`）。回覆文字由 `replyTextFor` 用 `switch` 分派，`LineCommand` 新增種類卻沒處理時編譯會失敗。

**`+1` 串接進行中**：`AttendanceRegistrar`、`MemberProfileFetcher` 的 port 與 adapter（含測試）已完成，還沒綁進 `line.module.ts`，`HandleIncomingMessageUseCase` 也還沒用到。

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
| — | `line.module.ts` | 把 port 綁到實作 |
| presentation | `line-webhook.controller.ts` | `POST /webhook`，依序把事件交給 use case |
| presentation | `line-signature.guard.ts` | 驗簽（`verifySignature` 純函式 + guard） |
| presentation | `line-webhook.dto.ts` | LINE webhook body 的型別，只定義用得到的欄位 |
| presentation | `line-webhook.mapper.ts` | `toInboundEvents()`：LINE JSON → `InboundEvent` |
| application | `inbound-event.ts` | 內部事件：`text-message` / `bot-joined` / `bot-left` |
| application | `ports/message-sender.ts` | port：`reply(replyToken, text)` |
| application | `ports/processed-event-store.ts` | port：`markIfNew(eventId)`，檢查與記錄必須是原子操作 |
| application | `ports/message-interpreter.ts` | port：`interpret(text)` → `LineCommand \| null` |
| application | `line-command.ts` | line 自己的指令型別（不直接用 conversation 的 `CommandDto`） |
| application | `handle-incoming-message.use-case.ts` | 去重後分派，唯一協調其他 context 的地方 |
| infrastructure | `line-messaging.client.ts` | `MessageSender` 實作，直接用 `fetch` 打 reply API（不用 `@line/bot-sdk`） |
| infrastructure | `in-memory-processed-event.store.ts` | `ProcessedEventStore` 實作，記最近 5,000 筆 |
| infrastructure | `conversation-message-interpreter.ts` | `MessageInterpreter` 實作：呼叫 conversation 的 `ParseCommandUseCase`，回傳 `LineCommand`（形狀和 `CommandDto` 一樣時直接回傳，不一樣時才寫轉換） |
| application | `ports/attendance-registrar.ts` | port：`findMemberName`、`registerSelf`、`registerGuest`，回傳 line 自己的 `RegistrationOutcome`（`registered` / `already-registered`、`playerName`、`position`） |
| application | `ports/member-profile-fetcher.ts` | port：`fetchDisplayName(groupId, userId)`，取群組成員在 LINE 的名字 |
| infrastructure | `attendance-registrar.adapter.ts` | `AttendanceRegistrar` 實作：呼叫 attendance 的 `FindMemberUseCase`、`RegisterAttendanceUseCase`（結果形狀一樣，直接回傳） |
| infrastructure | `member-profile-fetcher.adapter.ts` | `MemberProfileFetcher` 實作：`GET /v2/bot/group/{groupId}/member/{userId}`（不算訊息額度）；非 2xx 丟 `LineApiError`，沒有 `displayName` 丟錯 |

port 用 `abstract class` 而不是 `interface`：interface 編譯後消失，abstract class 可以直接當 Nest 的 DI token。

**其他 context 也用 port 接**：`line/application` 不 import 任何其他 context，需要什麼就在 `ports/` 定義；實作放在 `infrastructure/`，由它呼叫其他 context 的 use case。`line` 裡只有 `infrastructure/` 的 adapter 和 `line.module.ts` 認識其他 context。

## mapper 忽略的事件

- 不是群組來源（一對一聊天、room）
- `mode: 'standby'`（bot 沒有控制權）
- 非文字訊息（貼圖、圖片…）
- 不認得的事件類型（`follow`、`memberJoined`…），需要時再加

群組訊息的 `userId` 在使用者沒同意時不存在，轉成 `null`；之後 `+1` 要處理這種情況。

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
| `text-message` | 經 `MessageInterpreter` 解析：`ping` 回 `pong`；`+1` / `-1` 回固定文字；不是指令就忽略 | `conversation` 解析成 `Command` → 交給 `attendance` 並組回覆（`ping` 直接回 `pong`）、不是指令就忽略 |

完整流程見 `docs/domain.md` §6。

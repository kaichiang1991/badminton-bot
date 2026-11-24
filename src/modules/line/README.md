# line context

LINE 平台的入口與 adapter（Anti-Corruption Layer）。**這裡不放業務邏輯**。

**狀態：尚未實作**

## 職責

- `POST /webhook` 接收 LINE 事件
- 驗簽：`x-line-signature` = Base64(HMAC-SHA256(channel secret, 原始 body))，從 `req.rawBody` 取，用 `crypto.timingSafeEqual` 比對，失敗回 401
- 盡快回 200，重的工作不要卡住回應
- 用 `webhookEventId` 去重（LINE 可能重送）
- 把 LINE 的 JSON 轉成內部訊息，再轉給各 context
- 送出回覆：優先用 reply（免費），只有真的要主動通知時才用 push（按收件人數計費）

## 預計的檔案

| 層 | 檔案 | 說明 |
|---|---|---|
| presentation | `line-webhook.controller.ts` | `POST /webhook` |
| presentation | `line-signature.guard.ts` | 驗簽 |
| application | `handle-incoming-message.use-case.ts` | 唯一協調其他 context 的地方 |
| infrastructure | `line-messaging.client.ts` | 包 reply / push（`@line/bot-sdk` 或直接 fetch） |

設定用 `@nestjs/config` 讀 `LINE_CHANNEL_SECRET`、`LINE_CHANNEL_ACCESS_TOKEN`，不要寫進程式或印到 log。

## 事件怎麼分派

| LINE 事件 | 轉給 |
|---|---|
| `join` / `leave` | `group` 的 use case |
| `message`（文字） | `conversation.MessageClassifier` → 指令交給 `attendance`、規則直接回覆、其他忽略 |

完整流程見 `docs/domain.md` §6。

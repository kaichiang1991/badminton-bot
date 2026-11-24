# badminton-bot：專案須知（給 Claude Code）

這份文件整理了專案開始前已經決定的事、已經建好的基礎設施，以及接下來要做的工作。
分層與程式慣例見 `AGENTS.md`；這裡寫的是「為什麼這樣做」和「目前做到哪」。

## 1. 專案是什麼

- 一個 **LINE 群組 bot**，用 LINE 官方帳號 + Messaging API 加進一般 LINE 群組。
- 同時也是練手專案：練 **NestJS、DDD 分層、Docker 化、Cloud Run 部署**。寫法以「清楚示範概念」優先，不要為了省幾行而犧牲分層。
- bot 功能已確定：**篩選群組對話並自動回覆**、**記錄每週打球的人**。需求、通用語言、bounded context 與 domain model 見 `docs/domain.md`。超出那份文件的功能（費用、人數上限等），先問使用者再設計。

## 2. 技術選擇與原因

| 項目 | 選擇 | 原因 / 注意 |
|---|---|---|
| Framework | NestJS 12（`nest new` 產生，ESM、Vitest、oxlint） | 練 Nest 的 Module / DI / Guard |
| 語言 | TypeScript strict | |
| 架構 | DDD 分層（見 AGENTS.md） | 練手目的之一 |
| 執行環境 | Google Cloud Run | 流量小且間歇，閒置縮到 0，可在免費額度內；不選 Cloudflare Workers 是因為 Nest 的 decorator metadata / 冷啟動不適合 |
| 套件管理 | npm **11 以上** | npm 10 安裝這個專案會出現 `Cannot read properties of null (reading 'edgesOut')` |
| 資料庫（預定） | Postgres（Neon 或 Supabase 免費方案，尚未開） | 目前用 in-memory repository |

## 3. 已經建好的基礎設施

### GitHub
- Repo：`kaichiang1991/badminton-bot`（Private），本機在 `~/Documents/dev/badminton-bot`，branch `main`。

### Google Cloud
- 專案：`badminton-bot`（ID `badminton-bot-515707`），已綁付費帳單帳戶。
- 已啟用 API：Cloud Run Admin、Artifact Registry、Cloud Build、Cloud Scheduler。
- **不使用 Secret Manager**（使用者決定）：LINE 密鑰以明文環境變數設定在 Cloud Run 服務上。
- Cloud Run 服務：`line-bot`，region `asia-east1`
  - 網址：`https://line-bot-626201802379.asia-east1.run.app`
  - 目前跑的是 Google 的 hello 範例容器，部署本專案後會換成新的 revision，網址不變
  - 設定：允許公開存取、以要求為依據計費、最少 0 / 最多 1 instance、Ingress 全部、512 MiB / 1 vCPU、啟動時增加 CPU、port 8080
- 預算：Cloud Run 支出上限每月 $1（超過會暫停 Cloud Run），帳單帳戶另有 $1 預算警告。

### LINE（測試用官方帳號）
- 官方帳號：`羽球bot`（basic ID `@307ihamw`），輕用量（免費）方案。
- Provider：`凱強`（綁定不可變更）。Messaging API Channel ID：`2012777444`。
- 已設定：聊天 關閉、加入好友的歡迎訊息 關閉、自動回應訊息 關閉、**接受邀請加入群組**。
- **尚未設定**：Webhook URL（部署後填 `https://line-bot-626201802379.asia-east1.run.app/webhook`，再到回應設定打開 Webhook）。
- Channel secret / access token 只放在本機 `.env` 與 Cloud Run 環境變數，不要寫進 repo。
- 正式用官方帳號尚未建立。

### 部署指令
```bash
gcloud run deploy line-bot --source . --region asia-east1 --project badminton-bot-515707
```
`--source .` 會用 Dockerfile 經 Cloud Build 建 image、推到 Artifact Registry、再部署。

## 4. LINE 平台的規則（實作時一定要遵守）

- **驗簽**：每個 webhook 要驗 `x-line-signature` = Base64(HMAC-SHA256(channel secret, **原始 request body**))。必須用原始 body，`main.ts` 已開 `rawBody: true`，從 `req.rawBody` 取。驗簽失敗回 401。比對用 constant-time（`crypto.timingSafeEqual`）。
- **快速回 200**：webhook 要盡快回應，重的工作不要卡住回應。
- **去重**：LINE 可能重送事件，用 `webhookEventId` 去重；`deliveryContext.isRedelivery` 可參考。
- **reply vs push 的費用**：
  - reply（用 replyToken，只能用一次、要盡快用）**不算**訊息額度 → 優先用。
  - push 算額度，而且**按收件人數計算**：推一則到 50 人的群組 = 50 則。免費方案額度很少，只有真的要主動通知時才用 push。
- **群組相關事件**：`join`（bot 進群，可 reply）、`leave`（bot 被移出）、`memberJoined` / `memberLeft`、`message`。groupId 在 `event.source.groupId`。
- 取得群組成員 user ID 清單的 API 只開放給認證 / Premium 帳號，不要依賴它。
- bot 不能加入 LINE 社群（OpenChat），只能加入一般群組。

## 5. Cloud Run 的限制（影響設計）

- 會縮到 0：**不要用 `@nestjs/schedule` 或任何程式內排程**，也不要把狀態只存在記憶體。
- 定時推播的做法：寫一個 `POST /cron/<job>` endpoint，用 secret header 保護（guard），由 **Cloud Scheduler** 定時呼叫。
- 監聽 `process.env.PORT`（預設 8080）。
- 機密（LINE channel secret / access token）在 Cloud Run 以**明文環境變數**設定（console 或 `gcloud run services update --update-env-vars`）；`gcloud run deploy` 會沿用既有的環境變數。本機用 `.env`（已在 .gitignore），範本是 `.env.example`。**不要把任何 token 寫進程式或 commit，也不要把 `process.env` 印到 log。**

## 6. 環境規劃

- 目前只有一個 Cloud Run 服務 `line-bot`。
- 之後預計：
  - LINE 官方帳號開兩個，測試用和正式用。
  - Cloud Run 多一個 `line-bot-staging`，同一份程式、不同環境變數。
- 本機開發時，用 cloudflared / ngrok 開臨時 HTTPS 網址，填到**測試用**官方帳號的 webhook，不要動正式帳號。

## 7. 目前程式狀態

- `shared/domain/`：Entity、ValueObject、AggregateRoot（含領域事件記錄）、DomainEvent。
- `modules/group/`：完整走過一次分層的範例
  - `Group` 聚合：`join` / `leave` / `rejoin`，記錄 `BotJoinedGroup` / `BotLeftGroup` 事件
  - `GroupRepository` 介面 + `GROUP_REPOSITORY` token
  - `RegisterGroupUseCase`、`LeaveGroupUseCase`
  - `InMemoryGroupRepository`
- `modules/conversation/`：domain 完成，包括 `Matcher`、`ReplyRule`、`REPLY_RULES`（目前是空的）、`MessageClassifier`。
- `modules/attendance/`：domain 完成，包括 `Player`、`Session` 聚合、`Attendance` entity、`WeekOf`，以及 in-memory repository；use case 尚未實作。
- `modules/line/`：只有空資料夾（presentation / application / infrastructure）。
- `health/`：`GET /`、`GET /healthz`。
- 測試：domain 和 use case 的單元測試、`/healthz` 的 e2e 測試都通過。
- `@nestjs/observe` 是 `nest new` 預設接上的，沒設 key 不會送資料；不需要的話可以移除。

## 8. 建議的下一步（依序）

0. **`attendance` use case**：Register / Cancel / GetWeeklyRoster（流程見 `docs/domain.md` §6）
1. **`line` context：webhook 入口**（含 `HandleIncomingMessageUseCase`，協調 conversation 與 attendance）
   - `presentation/line-webhook.controller.ts`：`POST /webhook`
   - `presentation/line-signature.guard.ts`：驗簽
   - `infrastructure/line-messaging.client.ts`：包 reply / push（可用 `@line/bot-sdk` 或直接 fetch）
   - 把 `join` / `leave` 事件轉給 `group` context 的 use case
   - 用 `@nestjs/config` 讀 `LINE_CHANNEL_SECRET`、`LINE_CHANNEL_ACCESS_TOKEN`
2. **事件去重**（webhookEventId）
3. **Postgres repository**：開 Neon / Supabase，實作 `PostgresGroupRepository`，在 `group.module.ts` 換綁定
4. **部署**：確認 Cloud Run 環境變數已設定、`gcloud run deploy`，把 Cloud Run 網址 + `/webhook` 填到 LINE Developers Console
5. **cron endpoint + Cloud Scheduler**（有定時通知需求時）
6. 之後要做費用時，新增 `billing` context

## 9. 工作方式

- 每個改動都要有對應的單元測試；domain 層的測試不依賴 Nest。
- 提交前跑 `npm run lint`、`npm test`、`npx tsc --noEmit`。
- 有不可逆或會花錢的操作（GCP 設定、推播到正式群組、刪資源）先問使用者。
- 使用者的工作語言是繁體中文（台灣）。

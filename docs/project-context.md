# badminton-bot：專案須知（給 Claude Code）

這份文件整理了專案開始前已經決定的事、已經建好的基礎設施，以及接下來要做的工作。
分層與程式慣例見 `AGENTS.md`；這裡寫的是「為什麼這樣做」和「目前做到哪」。

## 1. 專案是什麼

- 一個 **LINE 群組 bot**，用 LINE 官方帳號 + Messaging API 加進一般 LINE 群組。
- 同時也是練手專案：練 **NestJS、DDD 分層、Docker 化、Cloud Run 部署**。寫法以「清楚示範概念」優先，不要為了省幾行而犧牲分層。
- bot 功能已確定：**解析群組指令並回覆**（回覆都是查資料的動態內容，沒有固定文字的自動回覆）、**記錄每週打球的人**、**季租**（季租成員每場自動報名、整團暫停順延；domain、開場、`/season` 開季、`/add` 加成員、`/pause` 暫停與 `/resume` 取消暫停已實作，`/detail` 實作中）。需求、通用語言、bounded context 與 domain model 見 `docs/domain.md`。超出那份文件的功能（費用、人數上限等），先問使用者再設計。

## 2. 技術選擇與原因

| 項目 | 選擇 | 原因 / 注意 |
|---|---|---|
| Framework | NestJS 12（`nest new` 產生，ESM、Vitest、oxlint） | 練 Nest 的 Module / DI / Guard |
| 語言 | TypeScript strict | |
| 架構 | DDD 分層（見 AGENTS.md） | 練手目的之一 |
| 執行環境 | Google Cloud Run | 流量小且間歇，閒置縮到 0，可在免費額度內；不選 Cloudflare Workers 是因為 Nest 的 decorator metadata / 冷啟動不適合 |
| 套件管理 | npm **11 以上** | npm 10 安裝這個專案會出現 `Cannot read properties of null (reading 'edgesOut')` |
| 資料庫 | Postgres 17：本機用 `compose.yaml`，Cloud Run 用 **Neon** 免費方案（已開：AWS Singapore，資料庫 `badminton_bot`） | serverless、閒置自動暫停不計費，符合小流量；不選 Cloud SQL（無免費方案且持續計費）、Firestore（domain 是關聯式形狀）、Supabase（附帶功能用不到）。`attendance` 的 repository 已改用 Postgres |
| ORM / migration | **Prisma 7**（`prisma`、`@prisma/client`、`@prisma/adapter-pg`） | 使用者慣用（使用者決定），所以不用 Nest 官方整合的 `@nestjs/typeorm` / `@nestjs/drizzle`。Prisma 沒有 Nest 整合套件，自己包一個 `PrismaService`。細節見 §5.1 |

## 3. 已經建好的基礎設施

### GitHub
- Repo：`kaichiang1991/badminton-bot`（Private），本機在 `~/Documents/dev/badminton-bot`，branch `main`。

### Google Cloud
- 專案：`badminton-bot`（ID `badminton-bot-515707`），已綁付費帳單帳戶。
- 已啟用 API：Cloud Run Admin、Artifact Registry、Cloud Build、Cloud Scheduler。
- **不使用 Secret Manager**（使用者決定）：LINE 密鑰以明文環境變數設定在 Cloud Run 服務上。
- Cloud Run 服務：`line-bot`，region `asia-east1`
  - 網址：`https://line-bot-626201802379.asia-east1.run.app`
  - 另一個網址 `https://line-bot-wdsb6z2olq-de.a.run.app` 指向同一個服務
  - **已部署本專案**（2026-11-29 第一次部署），環境變數 `DATABASE_URL`（Neon pooled）、`LINE_CHANNEL_SECRET`、`LINE_CHANNEL_ACCESS_TOKEN` 都已設定
  - **`/healthz` 在 Cloud Run 上打不到**：Cloud Run 的前端保留了這個路徑，會回 Google 的 404，請求到不了容器。部署後檢查用 `GET /`（回 `{"status":"ok"}`）；`/healthz` 只在本機與容器內有用
  - 設定：允許公開存取、以要求為依據計費、最少 0 / 最多 1 instance、Ingress 全部、512 MiB / 1 vCPU、啟動時增加 CPU、port 8080
- 預算：Cloud Run 支出上限每月 $1（超過會暫停 Cloud Run），帳單帳戶另有 $1 預算警告。

### LINE（測試用官方帳號）
- 官方帳號：`羽球bot`（basic ID `@307ihamw`），輕用量（免費）方案。
- Provider：`凱強`（綁定不可變更）。Messaging API Channel ID：`2012777444`。
- 已設定：聊天 關閉、加入好友的歡迎訊息 關閉、自動回應訊息 關閉、**接受邀請加入群組**。
- Webhook：**已開啟**，URL 已改成 Cloud Run 的 `https://line-bot-626201802379.asia-east1.run.app/webhook`（本機開發要接 cloudflared 時再暫時改成臨時網址，測完改回來）。
- Channel secret / access token 只放在本機 `.env` 與 Cloud Run 環境變數，不要寫進 repo。
- 正式用官方帳號尚未建立。

### 部署指令
```bash
gcloud run deploy line-bot --source . --region asia-east1 --project badminton-bot-515707
```
`--source .` 會用 Dockerfile 經 Cloud Build 建 image、推到 Artifact Registry、再部署。
完整流程（改 schema 時的順序、部署後檢查、切回上一版）見 `docs/deployment.md`。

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

## 5.1 Prisma 的用法（實作 repository 時遵守）

- **只出現在 infrastructure**：`PrismaService`（`src/shared/infrastructure/prisma/`）由各 context 的 repository 實作注入；repository 負責把資料列轉成聚合。`domain/`、`application/` 不 import Prisma，也不 import 產生的型別。
- **需要 DB 的 context module 自己 `imports: [PrismaModule]`**（不是 `@Global`）。`AttendanceModule` 已經 import 它，所以 app 啟動需要 `DATABASE_URL`（本機 `.env`、Cloud Run 都要設；測試由 vitest 設定檔給測試資料庫）。
- **Prisma 7 的寫法**（和舊版不同，不要照舊教學寫）：
  - generator 是 `prisma-client`（不是 `prisma-client-js`），產生 ESM 的 TypeScript 到 `src/generated/prisma/`，從 `generated/prisma/client.js` import。這個資料夾不進 git，`npm install` 的 `postinstall` 會自動產生，改 schema 後跑 `npm run db:generate`。
  - 沒有 Rust engine，連線一定要給 driver adapter：`new PrismaClient({ adapter: new PrismaPg({ connectionString }) })`。
  - `schema.prisma` 的 `datasource` 不寫 `url`。CLI 的連線在 `prisma.config.ts`，而且 CLI 不會自己讀 `.env`（`prisma.config.ts` 裡用 `process.loadEnvFile()` 讀）。
- **兩個連線字串**：應用程式（`PrismaService`）只讀 `DATABASE_URL`；CLI（`prisma.config.ts`）讀 `DATABASE_URL_DIRECT`，沒設才用 `DATABASE_URL`。Neon 上前者填 pooled、後者填 direct；本機只設 `DATABASE_URL`。
- **不在啟動時連線**：`PrismaService` 沒有 `onModuleInit` 的 `$connect()`，第一次查詢才連，冷啟動不用等 DB。`main.ts` 開了 `enableShutdownHooks()`，收到 SIGTERM 時 `onModuleDestroy` 會 `$disconnect()`。
- **整合測試**（`*.int-spec.ts`，放在 repository 實作旁邊）：對真的 Postgres 跑，驗 SQL、unique index、排序。`npm run db:up` 後跑 `npm run test:int`（`vitest.config.int.ts`）；`npm test` 不包含它，不需要 DB。`attendance.module.int-spec.ts` 也是整合測試：module 綁的是 Prisma repository，單獨載入時要自己補 `ConfigModule.forRoot({ isGlobal: true, ignoreEnvFile: true })`。
  - **e2e 也需要 DB**（`npm run test:e2e` 前要 `npm run db:up`）：`vitest.config.e2e.ts` 把 `DATABASE_URL` 指到同一個測試資料庫，`test/e2e-global-setup.ts` 在整輪開始前套 migration 並清空資料表（只清一次，情境之間靠獨立的 groupId 隔離）。`test:int` 和 `test:e2e` 共用測試資料庫，不要同時跑。
  - 用獨立的資料庫 `badminton_bot_test`（`test/int/test-database-url.ts`，可用 `TEST_DATABASE_URL` 覆蓋），`test/int/global-setup.ts` 每次先跑 `prisma migrate deploy`（資料庫不存在會建立）。
  - 每個測試前 `truncateAll` 清空所有表；所有檔案共用一個資料庫，所以不平行跑。新增資料表時要把它加進 `test/int/test-database.ts` 的 `truncateAll`。
  - `createTestPrisma` 會拒絕名稱不是 `_test` 結尾的資料庫，避免清到開發或正式資料。
- **Prisma 7 的 `migrate dev` 不會自動 `generate`**：`npm run db:migrate` 已經串上 `prisma generate`；直接跑 `npx prisma migrate dev` 的話要自己再 `npm run db:generate`，否則 client 上沒有新的 model（`prisma.player` 是 `undefined`）。
- **指令**：`npm run db:up`（起本機 DB）、`db:migrate`（`prisma migrate dev` + `generate`，改 schema 後產生並套用 migration）、`db:deploy`（`prisma migrate deploy`，給正式環境）、`db:generate`、`db:studio`、`db:psql`、`db:reset`。
- **Schema 的決定**（`prisma/schema.prisma` 開頭也有寫）：
  - 一個聚合一組表；推算的值（`lastWeek` 等）和領域事件不存；`group_id` 目前沒有 FK。
  - 名單順序存 `attendances.position`、季租成員順序存 `season_members.position`（repository 依聚合裡的順序寫入），不用 serial。
  - `Season.pausedWeeks` 用陣列欄位 `paused_weeks`，不另開表。
  - 「同群組同名、沒綁 LINE 的球員視為同一人」由 partial unique index `players_unlinked_name_key`（`WHERE line_user_id IS NULL`）保證，用 Prisma 的 preview feature `partialIndexes` 寫在 schema 裡。
  - **沒有 optimistic locking**（使用者決定先不做）：兩個人同一瞬間對同一場 `+1`，後存的會蓋掉先存的。之後要做就在 `sessions` / `seasons` 加 `version` 欄位。
  - **webhook 去重不進 DB**（使用者決定）：留在記憶體的 `InMemoryProcessedEventStore`，原因見 `src/modules/line/README.md`。
- **Neon 的 migration 目前是部署前手動跑**：`DATABASE_URL_DIRECT='<Neon direct 連線>' npm run db:deploy`（`init` 已套用）。要不要放進部署流程還沒決定。對 Neon 跑 migration 會改到正式資料，先問使用者。
- **generator 要寫 `importFileExtension = "js"`**：Dockerfile 在 `npm ci`（`postinstall` 的 `prisma generate`）時還沒有 `tsconfig.json`，Prisma 偵測不到就會產生 `.ts` 的 import，容器啟動時 `ERR_MODULE_NOT_FOUND`。`.dockerignore` 也排除了 `src/generated`，本機 `docker build` 才和 Cloud Build 一致（`gcloud run deploy --source` 依 `.gitignore` 不會上傳它）。

## 6. 環境規劃

- 目前只有一個 Cloud Run 服務 `line-bot`。
- 之後預計：
  - LINE 官方帳號開兩個，測試用和正式用。
  - Cloud Run 多一個 `line-bot-staging`，同一份程式、不同環境變數。
- 本機開發時，用 cloudflared / ngrok 開臨時 HTTPS 網址，填到**測試用**官方帳號的 webhook，不要動正式帳號。

## 7. 目前程式狀態

- `shared/domain/`：Entity、ValueObject、AggregateRoot（含領域事件記錄）、DomainEvent。
- `shared/application/`：`UseCase<Input, Output>` interface，各 use case `implements` 它。
- `shared/infrastructure/prisma/`：`PrismaService`、`PrismaModule`，由 `AttendanceModule` import。`prisma/schema.prisma` 有 `players`、`sessions`、`attendances`、`seasons`、`season_members` 五張表與第一個 migration（`init`）。`attendance.module.ts` 的 `PlayerRepository`、`SessionRepository`、`SeasonRepository` **都已綁 Prisma 實作**（各有整合測試），資料存在 Postgres，重啟不會消失；app 啟動需要 `DATABASE_URL`。in-memory 的 repository 只剩 use case 的單元測試在用。本機 DB 用 `compose.yaml`（`npm run db:up`）。
- `modules/line/`：**已實作**。`POST /webhook` 驗簽 → 轉成內部事件 → 去重（記憶體）→ use case → reply。文字訊息經 `MessageInterpreter` port 交給 conversation 解析：`ping` → `pong`；`+1` / `+1 小明` 經 `AttendanceRegistrar`、`MemberProfileFetcher` port 交給 attendance 報名並回結果；`-1` / `-1 小明` 經 `AttendanceRegistrar` 交給 attendance 取消並回結果（不打 profile API）；季租暫停的週 `+1` / `-1` 都回「YYYY/MM/DD 這週暫停」；`/season 2026/12/2 12` 經 `SeasonManager` port 交給 attendance 開季並回結果，參數不對回用法提示；`/add @A @B` 由 mapper 把 mention 轉成 `mentionedUserIds`（濾掉 bot 自己、`@All`），逐人查名字（查不到 LINE profile 的只略過那個人）後經同一個 `SeasonManager` port 加入季租，回覆分別列出加入的、已是成員的、查不到的人數；`/pause` / `/pause 2026/12/30` 經 `SeasonManager` port 暫停目前場次那週 / 指定的打球日，回被暫停的日期與順延後的最後一場；`/resume` 參數相同，取消暫停；另有進群招呼。細節與已知問題見 `src/modules/line/README.md`。
- `modules/conversation/`：**實作中**，domain 的 `Matcher`、`CommandParser`（`+1` / `-1`、`ping`）、`SlashCommandParser`（`/` 開頭的斜線指令走同一條路徑，目前有 `/season`、`/add`（只看傳進來的 `mentionedUserIds`，不看文字）、`/pause` / `/resume`（日期可省略）、`/detail`（`show-season`，`line` 還沒接）；參數不對回 `invalid-usage`）已完成，application 的 `ParseCommandUseCase` 由 `ConversationModule` export（`ReplyRule` 已移除，回覆全部走 `Command`）。進度見 `src/modules/conversation/README.md`。
- `modules/attendance/`：**實作中**，domain（`Player`、`Session`、`Season`、`WeekOf`、`PlaySchedule` 等）、in-memory repository、`FindPlayerByLineUserUseCase`、`RegisterAttendanceUseCase`、`CancelAttendanceUseCase`（都支援本人 / 代報）已完成，由 `AttendanceModule` export。季租的開場也完成：`+1` / `-1` 都經 `CurrentSessionResolver` 找目前場次，沒有就開場並自動報名季租成員，暫停週回 `paused`。`OpenSeasonUseCase`（`/season`）已完成並接到 `line`；`AddSeasonMembersUseCase`（`/add`）也已完成並接到 `line`，所以季租成員的自動報名已經可以從 LINE 操作；`PauseSessionUseCase`（`/pause`）、`ResumeSessionUseCase`（`/resume`）也已完成並接到 `line`，暫停週可以從 LINE 操作；`GetSeasonDetailUseCase`（`/detail`，唯讀、不開場）已完成並由 `AttendanceModule` export，`line` 還沒接。`line` 的 `+1` 已接上（`AttendanceRegistrar`、`MemberProfileFetcher` 綁進 `LineModule`，`HandleIncomingMessageUseCase` 先 `FindPlayerByLineUserUseCase`、找不到才打 LINE 群組成員 profile API）；`-1` 也已接上 `CancelAttendanceUseCase`（同一個 `AttendanceRegistrar` port）。進度見 `src/modules/attendance/README.md`。
- `modules/group/`：只有空的分層資料夾，**尚未實作**。`README.md` 記錄它要做的事。
- `health/`：`GET /`、`GET /healthz`（Cloud Run 上只有 `/` 打得到，見 §3）。
- 設定：`@nestjs/config`，`AppModule` 用 `ConfigModule.forRoot({ isGlobal: true })` 讀 `.env`。
- 測試：各檔案旁的單元測試（`npm test`，不需要 DB）；repository 與 `AttendanceModule` 的整合測試（`npm run test:int`，需要 DB）；e2e 有 `/healthz` 和 `/webhook`（需要 DB；`vitest.config.e2e.ts` 給假的 LINE 環境變數與測試資料庫，`fetch` 被 mock，不會打到 LINE；`/add` 的 e2e 依網址分開回應 profile API 與 reply）。
- **已在 Cloud Run + Neon 上用測試用官方帳號實測過**（2026-11-29）：`ping`、`+1` 報名、`-1` 取消、`/season` 開季、`/add` 加成員（@mention）、`/pause` 暫停、`/resume` 取消暫停都正常。進群招呼之前用 cloudflared 實測過。
- 已移除 `nest new` 預設的 `@nestjs/observe`；production 的 log / 錯誤看 Cloud Run 的 Cloud Logging / Error Reporting。

## 8. 建議的下一步（依序）

0. ~~**`line` context：webhook 入口、驗簽、事件去重（記憶體）**~~（已完成）
1. **`conversation` context**（進行中，`+1` / `-1`、`ping` 已接到 `HandleIncomingMessageUseCase`）：剩 `名單`（`show-roster`），回覆要等 `attendance` 的 `GetWeeklyRosterUseCase`
2. **`attendance` context**（進行中，`RegisterAttendanceUseCase`、`CancelAttendanceUseCase` 已完成，`line` 的 `+1` / `-1` 已接上、已實測）：接下來 `GetWeeklyRosterUseCase`（之前先抽 `RosterQuery`，並改用 `CurrentSessionResolver`，見 `src/modules/attendance/README.md`）
3. **季租**（進行中，規格見 `docs/domain.md` §5 `Season` 與 §7）：
   1. ~~移除 `Player.type`（舊的 member / guest 是「有沒有 LINE 帳號」，不是季租），清理 member / guest 命名~~（已完成）
   2. ~~`attendance` 新增 `Season` 聚合與 `SeasonRepository`（in-memory）；開場改成 `+1` / `-1` / `名單` 任一個都會開場，並自動報名季租成員，暫停週不開場~~（已完成；`Season.reschedule` 暫緩，`名單` 等第 2 步的 `GetWeeklyRosterUseCase`）
   3. 季租管理指令 `/season`、`/add`（@mention）、`/pause`、`/resume`、`/detail`：`conversation` 解析，`line` 傳入 mentionees 並接上 use case（**進行中**：`/season`、`/add`、`/pause`、`/resume` 已完成、已實測，都是 `conversation` 的 `SlashCommandParser` → `line` 的 `SeasonManager` port → `attendance` 的 `OpenSeasonUseCase` / `AddSeasonMembersUseCase` / `PauseSessionUseCase` / `ResumeSessionUseCase`；`/detail` 的 `attendance`（`GetSeasonDetailUseCase`）與 `conversation`（`show-season`）已完成，剩 `line`：`SeasonManager.getSeasonDetail`、回覆文字、e2e）
4. **`group` context**：接 `join` / `leave` 事件
5. ~~**Postgres repository**：用 Prisma 實作 `attendance` 的三個 repository 並換綁定~~（已完成；`line` 的去重 store 維持記憶體，不換）。Neon 已開、migration 已套用、Cloud Run 已設 `DATABASE_URL`，已實測
6. ~~**部署**：Cloud Run 環境變數、`gcloud run deploy`、LINE webhook URL 改成 Cloud Run 網址~~（已完成並在群組實測；之後改版重跑 §3 的部署指令，有新 migration 先手動 `db:deploy`）
7. **cron endpoint + Cloud Scheduler**（有定時通知需求時）
8. 之後要做費用時，新增 `billing` context

## 9. 工作方式

- 每個改動都要有對應的單元測試；domain 層的測試不依賴 Nest。
- 提交前跑 `npm run lint`、`npm test`、`npx tsc --noEmit`，以及 `npm run test:int`、`npm run test:e2e`（這兩個要先 `npm run db:up`）。
- 有不可逆或會花錢的操作（GCP 設定、推播到正式群組、刪資源）先問使用者。
- 使用者的工作語言是繁體中文（台灣）。

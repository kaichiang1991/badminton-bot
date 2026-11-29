# 部署手冊

把 badminton-bot 部署到 Cloud Run、把 schema 變更套到 Neon 的操作步驟。
基礎設施的設定與「為什麼這樣選」見 `docs/project-context.md` §2、§3、§5。

## 1. 環境一覽

| 項目 | 值 |
|---|---|
| GCP 專案 | `badminton-bot-515707` |
| Cloud Run 服務 | `line-bot`，region `asia-east1` |
| 服務網址 | `https://line-bot-626201802379.asia-east1.run.app`（`https://line-bot-wdsb6z2olq-de.a.run.app` 是同一個服務） |
| LINE webhook | `https://line-bot-626201802379.asia-east1.run.app/webhook` |
| 資料庫 | Neon，AWS Singapore，資料庫 `badminton_bot` |
| Cloud Run 上的環境變數 | `DATABASE_URL`（Neon **pooled**）、`LINE_CHANNEL_SECRET`、`LINE_CHANNEL_ACCESS_TOKEN` |

連線字串與 LINE 密鑰不寫進 repo。Neon 的連線字串從 Neon console 的 **Connect** 複製：

- **pooled**（host 帶 `-pooler`）：給應用程式，也就是 Cloud Run 的 `DATABASE_URL`。
- **direct**（host 不帶 `-pooler`）：只給 migration 用，放在指令前面的 `DATABASE_URL_DIRECT`。

## 2. 事前準備（每台機器一次）

```bash
gcloud auth login          # 用擁有 badminton-bot-515707 的 Google 帳號
```

下面的指令都帶 `--project`，不依賴 gcloud 的預設專案。

## 3. 只改程式（沒動 `prisma/schema.prisma`）

1. 本機驗證：

   ```bash
   npm run lint && npm test && npx tsc --noEmit
   npm run db:up && npm run test:int && npm run test:e2e
   ```

2. Commit。
3. 部署：

   ```bash
   gcloud run deploy line-bot --source . --region asia-east1 --project badminton-bot-515707
   ```

   `--source .` 會用 Dockerfile 經 Cloud Build 建 image、推到 Artifact Registry、再部署，大約 3 到 5 分鐘。
   環境變數、公開存取、最少 0 / 最多 1 instance 等設定會沿用，不用再帶。
4. 照 §6 檢查。

## 4. 有改 schema

1. 改 `prisma/schema.prisma`。
2. 在本機產生 migration 並套到本機 DB（會問 migration 名稱，並重新產生 client）：

   ```bash
   npm run db:migrate
   ```

3. 新增資料表時，把它加進 `test/int/test-database.ts` 的 `truncateAll`。
4. 改 repository 與測試，跑 §3 第 1 步的驗證。
5. Commit，`prisma/migrations/` 底下新產生的資料夾要一起進 git。
6. **先**對 Neon 套 migration（direct 連線）：

   ```bash
   DATABASE_URL_DIRECT='<Neon direct 連線字串>' npm run db:deploy
   ```

   輸出的 `Datasource "db"` 那行會顯示 host，確認是 `neon.tech`。
7. **再**部署（同 §3 第 3 步），然後照 §6 檢查。

### 順序與相容性

migration 套完到新版上線之間有幾分鐘，線上還是舊程式在讀寫新的 schema。

- **只加東西的變更**（新表、nullable 欄位、有預設值的欄位）：照上面的順序做就安全。
- **會破壞舊程式的變更**（刪欄位、改名、加沒有預設值的 NOT NULL）：舊程式在那幾分鐘會出錯。
  流量小，挑沒人用的時段做通常可以接受；要完全不中斷就拆成兩次部署，先上不再使用舊欄位的程式，下一版再刪欄位。

### 不要做的事

- **不要對 Neon 跑 `npm run db:migrate`**（`prisma migrate dev`）。它是開發用的，偵測到不一致時可能要求重置資料庫。Neon 只跑 `db:deploy`。
- **`db:deploy` 一定要帶 `DATABASE_URL_DIRECT`**。沒帶時 `prisma.config.ts` 會退回用 `.env` 的 `DATABASE_URL`，migration 會套到本機 DB。

## 5. 改環境變數

只更新列出的變數，其他的保留；會產生新的 revision：

```bash
gcloud run services update line-bot --region asia-east1 --project badminton-bot-515707 \
  --update-env-vars 'DATABASE_URL=<Neon pooled 連線字串>'
```

值裡面有逗號時，用 `^##^` 開頭改掉分隔符號，例如 `--update-env-vars '^##^A=1##B=2'`。

## 6. 部署後檢查

1. `GET /` 回 `{"status":"ok"}`：

   ```bash
   curl https://line-bot-626201802379.asia-east1.run.app/
   ```

   **不要用 `/healthz`**：Cloud Run 的前端保留了這個路徑，會回 Google 的 404，請求到不了容器。
2. 沒帶簽章的 webhook 要回 401：

   ```bash
   curl -s -o /dev/null -w '%{http_code}\n' -X POST -H 'content-type: application/json' \
     -d '{"events":[]}' https://line-bot-626201802379.asia-east1.run.app/webhook
   ```

3. 在測試群組打 `ping`，要回 `pong`；有改到的指令也各試一次。

Neon 免費方案閒置 5 分鐘會暫停，暫停後第一個要查 DB 的指令會多等大約一秒。

## 7. 出問題時

### 看 log

```bash
gcloud run services logs read line-bot --region asia-east1 --project badminton-bot-515707 --limit 50
```

部署失敗時，`gcloud run deploy` 的錯誤訊息會附該 revision 的 Logs URL。

### 新版壞了：切回上一個 revision

不用重新建置：

```bash
gcloud run revisions list --service line-bot --region asia-east1 --project badminton-bot-515707
gcloud run services update-traffic line-bot --to-revisions <上一個 revision>=100 \
  --region asia-east1 --project badminton-bot-515707
```

之後修好再部署時，加 `--to-latest` 讓流量回到最新的 revision：

```bash
gcloud run services update-traffic line-bot --to-latest --region asia-east1 --project badminton-bot-515707
```

### migration 套錯了

`prisma migrate deploy` 只會往前，沒有自動回復。再寫一個新的 migration 修正；資料壞掉時可以從 Neon console 把資料庫還原到某個時間點。

### 已經遇過的問題

- **容器啟動時 `ERR_MODULE_NOT_FOUND: .../dist/generated/prisma/internal/class.ts`**：
  Dockerfile 在 `npm ci`（`postinstall` 的 `prisma generate`）時還沒有 `tsconfig.json`，Prisma 會產生 `.ts` 的 import。
  `prisma/schema.prisma` 的 generator 已經寫死 `importFileExtension = "js"`，不要拿掉。
- **本機 `docker build` 正常、Cloud Build 的 image 卻壞掉**：
  `gcloud run deploy --source` 依 `.gitignore` 上傳，不含 `src/generated/`。`.dockerignore` 也排除了它，本機建置才會和 Cloud Build 一致。
  要在本機先驗 image：

  ```bash
  docker build -t badminton-bot:local .
  docker run --rm -p 8080:8080 -e DATABASE_URL=postgresql://x:x@localhost:5432/x \
    -e LINE_CHANNEL_SECRET=dummy -e LINE_CHANNEL_ACCESS_TOKEN=dummy badminton-bot:local
  curl localhost:8080/healthz
  ```

## 8. 本機開發接 LINE

用 cloudflared / ngrok 開臨時網址時，要把 LINE Developers Console 的 Webhook URL 暫時改成臨時網址。
測完改回 §1 的 Cloud Run 網址，否則線上的 bot 收不到訊息。

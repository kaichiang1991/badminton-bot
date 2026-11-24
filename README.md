# badminton-bot

LINE 群組 bot，NestJS + TypeScript，DDD 分層，部署在 Google Cloud Run。

## 開發

```bash
npm install          # 需要 npm 11 以上（Node 24 內建）
cp .env.example .env
npm run start:dev    # http://localhost:8080/healthz
npm test
```

## 部署

```bash
gcloud run deploy line-bot --source . --region asia-east1 --project badminton-bot-515707
```

## 架構

見 [AGENTS.md](./AGENTS.md#architecture-ddd)。

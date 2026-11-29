import { defineConfig } from 'prisma/config';

// Prisma CLI（migrate、generate、studio）用的設定；應用程式不讀這個檔，連線在 PrismaService。
// Prisma 7 的 CLI 不會自己讀 .env。Docker / CI 沒有 .env，所以讀不到就略過。
try {
  process.loadEnvFile();
} catch {
  // 沒有 .env：用環境本來就有的變數
}

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: {
    path: 'prisma/migrations',
  },
  datasource: {
    // migration 要用 direct 連線。Neon 上 DATABASE_URL 是 pooled（不適合跑 DDL），
    // 所以另外給 DATABASE_URL_DIRECT；本機只有一種連線，沒設就用 DATABASE_URL。
    url: process.env.DATABASE_URL_DIRECT ?? process.env.DATABASE_URL,
  },
});

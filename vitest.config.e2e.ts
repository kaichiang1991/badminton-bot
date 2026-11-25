import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    globals: true,
    root: './',
    include: ['**/*.e2e-spec.ts'],
    // 假的 LINE 設定。process.env 優先於 .env，所以不會用到本機真正的密鑰
    env: {
      LINE_CHANNEL_SECRET: 'e2e-channel-secret',
      LINE_CHANNEL_ACCESS_TOKEN: 'e2e-access-token',
    },
  },
});

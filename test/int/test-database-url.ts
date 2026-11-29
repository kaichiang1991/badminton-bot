/**
 * 整合測試用的資料庫。和開發用的 `badminton_bot` 分開，測試清空資料表不會動到開發資料。
 * 要換位置（例如 CI）就設 TEST_DATABASE_URL，資料庫名稱必須是 `_test` 結尾。
 */
export const TEST_DATABASE_URL =
  process.env.TEST_DATABASE_URL ??
  'postgresql://badminton:badminton@localhost:5432/badminton_bot_test';

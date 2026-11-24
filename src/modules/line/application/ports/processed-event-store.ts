/**
 * 記錄處理過的 webhookEventId，用來去重（LINE 可能重送同一個事件）。
 */
export abstract class ProcessedEventStore {
  /**
   * 第一次看到這個 eventId：記下來並回 true；已經看過：回 false。
   * 「檢查 + 記錄」必須是同一個原子操作，否則兩個同時進來的重送都會被當成新的。
   * 換成 Postgres 時用 `INSERT ... ON CONFLICT DO NOTHING`，看影響列數。
   */
  abstract markIfNew(eventId: string): Promise<boolean>;
}

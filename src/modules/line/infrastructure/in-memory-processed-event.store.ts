import { ProcessedEventStore } from '../application/ports/processed-event-store.js';

export const DEFAULT_MAX_EVENTS = 5_000;

/**
 * 記憶體版去重。Node 單執行緒，has + add 之間不會被插隊，所以是原子的。
 *
 * 限制：Cloud Run 縮到 0 或重啟就清空。目前決定不換成 Postgres，原因見 README 的已知問題。
 * 只保留最近 maxEvents 筆（Set 依插入順序迭代，超過就刪最舊的），避免記憶體一直長。
 *
 * 建構子有參數，在 module 裡用 useValue / useFactory 建立，不靠 Nest 自動注入。
 */
export class InMemoryProcessedEventStore extends ProcessedEventStore {
  private readonly seen = new Set<string>();

  constructor(private readonly maxEvents = DEFAULT_MAX_EVENTS) {
    super();
  }

  markIfNew(eventId: string): Promise<boolean> {
    if (this.seen.has(eventId)) {
      return Promise.resolve(false);
    }
    this.seen.add(eventId);
    if (this.seen.size > this.maxEvents) {
      const oldest = this.seen.values().next().value!;
      this.seen.delete(oldest);
    }
    return Promise.resolve(true);
  }
}

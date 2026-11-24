import { InMemoryProcessedEventStore } from './in-memory-processed-event.store.js';

describe('InMemoryProcessedEventStore', () => {
  it('returns true the first time and false afterwards', async () => {
    const store = new InMemoryProcessedEventStore();

    expect(await store.markIfNew('A')).toBe(true);
    expect(await store.markIfNew('A')).toBe(false);
    expect(await store.markIfNew('B')).toBe(true);
  });

  it('forgets the oldest event once over capacity', async () => {
    const store = new InMemoryProcessedEventStore(2);
    await store.markIfNew('A');
    await store.markIfNew('B');
    await store.markIfNew('C'); // A 被擠掉

    expect(await store.markIfNew('B')).toBe(false);
    expect(await store.markIfNew('C')).toBe(false);
    expect(await store.markIfNew('A')).toBe(true);
  });

  it('treats concurrent calls with the same id as one', async () => {
    const store = new InMemoryProcessedEventStore();

    const results = await Promise.all([store.markIfNew('A'), store.markIfNew('A')]);

    expect(results.filter(Boolean)).toHaveLength(1);
  });
});

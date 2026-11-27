import type { DomainEvent } from '../../../shared/domain/index.js';
import { SeasonOpened } from './season-events.js';

describe('Season events', () => {
  const now = new Date('2026-11-25T04:00:00Z');

  it('SeasonOpened keeps its name and payload', () => {
    const event = new SeasonOpened('S1', 'C123', '2026-W49', 12, now);
    expect(event).toMatchObject({
      eventName: 'SeasonOpened',
      seasonId: 'S1',
      groupId: 'C123',
      firstWeek: '2026-W49',
      count: 12,
      occurredAt: now,
    });
  });

  it('can be handled as DomainEvent', () => {
    // 缺少 DomainEvent 要求的欄位時，這行會編譯失敗
    const events: DomainEvent[] = [new SeasonOpened('S1', 'C123', '2026-W49', 12, now)];
    expect(events.map((e) => e.eventName)).toEqual(['SeasonOpened']);
  });
});

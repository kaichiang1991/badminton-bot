import type { DomainEvent } from '../../../shared/domain/index.js';
import {
  SeasonMemberAdded,
  SeasonOpened,
  SeasonWeekPaused,
  SeasonWeekResumed,
} from './season-events.js';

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

  it('SeasonMemberAdded keeps its name and payload', () => {
    const event = new SeasonMemberAdded('S1', 'P1', now);
    expect(event).toMatchObject({
      eventName: 'SeasonMemberAdded',
      seasonId: 'S1',
      playerId: 'P1',
      occurredAt: now,
    });
  });

  it('SeasonWeekPaused keeps its name and payload', () => {
    const event = new SeasonWeekPaused('S1', '2026-W50', now);
    expect(event).toMatchObject({
      eventName: 'SeasonWeekPaused',
      seasonId: 'S1',
      week: '2026-W50',
      occurredAt: now,
    });
  });

  it('SeasonWeekResumed keeps its name and payload', () => {
    const event = new SeasonWeekResumed('S1', '2026-W50', now);
    expect(event).toMatchObject({
      eventName: 'SeasonWeekResumed',
      seasonId: 'S1',
      week: '2026-W50',
      occurredAt: now,
    });
  });

  it('can be handled as DomainEvent', () => {
    // 缺少 DomainEvent 要求的欄位時，這裡會編譯失敗
    const events: DomainEvent[] = [
      new SeasonOpened('S1', 'C123', '2026-W49', 12, now),
      new SeasonMemberAdded('S1', 'P1', now),
      new SeasonWeekPaused('S1', '2026-W50', now),
      new SeasonWeekResumed('S1', '2026-W50', now),
    ];
    expect(events.map((e) => e.eventName)).toEqual([
      'SeasonOpened',
      'SeasonMemberAdded',
      'SeasonWeekPaused',
      'SeasonWeekResumed',
    ]);
  });
});

import type { DomainEvent } from '../../../shared/domain/index.js';
import { PlayerCreated, PlayerLinkedToLine } from './player-events.js';

describe('Player events', () => {
  const now = new Date('2026-11-25T04:00:00Z');

  it('PlayerCreated keeps its name and payload', () => {
    const event = new PlayerCreated('P1', 'C123', 'guest', now);
    expect(event).toMatchObject({
      eventName: 'PlayerCreated',
      playerId: 'P1',
      groupId: 'C123',
      playerType: 'guest',
      occurredAt: now,
    });
  });

  it('PlayerLinkedToLine keeps its name and payload', () => {
    const event = new PlayerLinkedToLine('P1', 'U456', now);
    expect(event).toMatchObject({
      eventName: 'PlayerLinkedToLine',
      playerId: 'P1',
      lineUserId: 'U456',
      occurredAt: now,
    });
  });

  it('can be handled as DomainEvent', () => {
    // 缺少 DomainEvent 要求的欄位時，這兩行會編譯失敗
    const events: DomainEvent[] = [
      new PlayerCreated('P1', 'C123', 'member', now),
      new PlayerLinkedToLine('P1', 'U456', now),
    ];
    expect(events.map((e) => e.eventName)).toEqual(['PlayerCreated', 'PlayerLinkedToLine']);
  });
});

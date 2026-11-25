import type { DomainEvent } from '../../../shared/domain/index.js';
import type { PlayerType } from './player-type.js';

/**
 * Player 的領域事件。欄位只放字串、不放 PlayerId 等 VO：
 * 事件之後可能發給其他 context，跨 context 只傳 ID。
 */
export class PlayerCreated implements DomainEvent {
  readonly eventName = 'PlayerCreated';

  constructor(
    readonly playerId: string,
    readonly groupId: string,
    readonly playerType: PlayerType,
    readonly occurredAt: Date,
  ) {}
}

export class PlayerLinkedToLine implements DomainEvent {
  readonly eventName = 'PlayerLinkedToLine';

  constructor(
    readonly playerId: string,
    readonly lineUserId: string,
    readonly occurredAt: Date,
  ) {}
}

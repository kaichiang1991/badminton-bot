import { DomainEvent } from '../../../shared/domain/index.js';
import type { PlayerType } from './player.js';

export class PlayerCreated implements DomainEvent {
  readonly eventName = 'attendance.player-created';
  readonly occurredAt = new Date();
  constructor(
    readonly playerId: string,
    readonly groupId: string,
    readonly type: PlayerType,
  ) {}
}

export class PlayerLinkedToLine implements DomainEvent {
  readonly eventName = 'attendance.player-linked-to-line';
  readonly occurredAt = new Date();
  constructor(
    readonly playerId: string,
    readonly lineUserId: string,
  ) {}
}

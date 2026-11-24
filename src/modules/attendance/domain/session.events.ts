import { DomainEvent } from '../../../shared/domain/index.js';

export class PlayerRegistered implements DomainEvent {
  readonly eventName = 'attendance.player-registered';
  readonly occurredAt = new Date();
  constructor(
    readonly sessionId: string,
    readonly playerId: string,
    readonly registeredBy: string,
  ) {}
}

export class PlayerCancelled implements DomainEvent {
  readonly eventName = 'attendance.player-cancelled';
  readonly occurredAt = new Date();
  constructor(
    readonly sessionId: string,
    readonly playerId: string,
  ) {}
}

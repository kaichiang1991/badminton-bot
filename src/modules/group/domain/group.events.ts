import { DomainEvent } from '../../../shared/domain/index.js';

export class BotJoinedGroup implements DomainEvent {
  readonly eventName = 'group.bot-joined';
  readonly occurredAt = new Date();
  constructor(readonly groupId: string) {}
}

export class BotLeftGroup implements DomainEvent {
  readonly eventName = 'group.bot-left';
  readonly occurredAt = new Date();
  constructor(readonly groupId: string) {}
}

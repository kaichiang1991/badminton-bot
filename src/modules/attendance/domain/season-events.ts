import { DomainEvent } from '../../../shared/domain/index.js';

export class SeasonOpened implements DomainEvent {
  readonly eventName = 'SeasonOpened';

  constructor(
    readonly seasonId: string,
    readonly groupId: string,
    readonly firstWeek: string, // WeekOf.toString()，例如 '2026-W49'
    readonly count: number,
    readonly occurredAt: Date,
  ) {}
}

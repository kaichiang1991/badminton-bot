import type { DomainEvent } from '../../../shared/domain/index.js';

/**
 * Season 的領域事件。欄位只放字串 / 數字、不放 SeasonId、WeekOf 等 VO：
 * 事件之後可能發給其他 context，跨 context 只傳 ID。
 */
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

export class SeasonMemberAdded implements DomainEvent {
  readonly eventName = 'SeasonMemberAdded';

  constructor(
    readonly seasonId: string,
    readonly playerId: string,
    readonly occurredAt: Date,
  ) {}
}

/** 整團某週停打：暫停是 Season 的狀態，不是 Session 的。 */
export class SeasonWeekPaused implements DomainEvent {
  readonly eventName = 'SeasonWeekPaused';

  constructor(
    readonly seasonId: string,
    readonly week: string, // WeekOf.toString()
    readonly occurredAt: Date,
  ) {}
}

export class SeasonWeekResumed implements DomainEvent {
  readonly eventName = 'SeasonWeekResumed';

  constructor(
    readonly seasonId: string,
    readonly week: string, // WeekOf.toString()
    readonly occurredAt: Date,
  ) {}
}

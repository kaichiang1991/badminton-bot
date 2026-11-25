import type { DomainEvent } from '../../../shared/domain/index.js';

/**
 * Session 的領域事件。欄位只放字串、不放 SessionId 等 VO：
 * 事件之後可能發給其他 context，跨 context 只傳 ID。
 * sessionId 用 `SessionId.toString()` 的形式（`C123:2026-W48`）。
 */
export class SessionOpened implements DomainEvent {
  readonly eventName = 'SessionOpened';

  constructor(
    readonly sessionId: string,
    readonly occurredAt: Date,
  ) {}
}

export class AttendanceRegistered implements DomainEvent {
  readonly eventName = 'AttendanceRegistered';

  constructor(
    readonly sessionId: string,
    readonly playerId: string,
    readonly occurredAt: Date,
  ) {}
}

export class AttendanceCancelled implements DomainEvent {
  readonly eventName = 'AttendanceCancelled';

  constructor(
    readonly sessionId: string,
    readonly playerId: string,
    readonly occurredAt: Date,
  ) {}
}

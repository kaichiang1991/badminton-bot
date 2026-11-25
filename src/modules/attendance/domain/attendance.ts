import { Entity } from '../../../shared/domain/index.js';
import type { PlayerId } from './player-id.js';

/**
 * 一筆報名。身分是 playerId：同一個 Session 裡一個球員最多一筆。
 * 只能透過 Session 建立與移除；取消後再報名由 Session 重建一筆新的。
 */
export class Attendance extends Entity<PlayerId> {
  private constructor(
    id: PlayerId,
    readonly registeredAt: Date,
  ) {
    super(id);
  }

  static of(playerId: PlayerId, registeredAt: Date): Attendance {
    return new Attendance(playerId, registeredAt);
  }
}

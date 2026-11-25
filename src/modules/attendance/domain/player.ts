import { AggregateRoot } from '../../../shared/domain/index.js';
import { PlayerId } from './player-id.js';
import { PlayerType } from './player-type.js';

export class Player extends AggregateRoot<PlayerId> {
  private constructor(
    id: PlayerId,
    readonly groupId: string,
    private _displayName: string,
    private _lineUserId: string | null,
  ) {
    super(id);
  }

  static createMember(params: {
    id: PlayerId;
    groupId: string;
    displayName: string;
    lineUserId: string;
    now: Date;
  }): Player {
    return new Player(
      params.id,
      Player.requireNonBlank(params.groupId, 'groupId'),
      Player.requireNonBlank(params.displayName, 'displayName').trim(),
      Player.requireNonBlank(params.lineUserId, 'lineUserId'),
    );
  }

  static createGuest(params: {
    id: PlayerId;
    groupId: string;
    displayName: string;
    now: Date;
  }): Player {
    return new Player(
      params.id,
      Player.requireNonBlank(params.groupId, 'groupId'),
      Player.requireNonBlank(params.displayName, 'displayName').trim(),
      null,
    );
  }

  /**
   * 空字串或全空白就丟錯，否則原樣回傳（要不要 trim 由呼叫端決定：
   * displayName 會 trim；groupId、lineUserId 是 LINE 給的 ID，照原樣存）。
   */
  private static requireNonBlank(value: string, field: string): string {
    if (value.trim().length === 0) {
      throw new Error(`${field} cannot be empty`);
    }
    return value;
  }

  get displayName(): string {
    return this._displayName;
  }
  get lineUserId(): string | null {
    return this._lineUserId;
  }
  get type(): PlayerType {
    return !!this._lineUserId ? 'member' : 'guest';
  }
}

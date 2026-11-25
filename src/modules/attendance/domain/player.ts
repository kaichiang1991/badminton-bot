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
      params.groupId,
      params.displayName,
      params.lineUserId,
    );
  }

  static createGuest(params: {
    id: PlayerId;
    groupId: string;
    displayName: string;
    now: Date;
  }): Player {
    return new Player(params.id, params.groupId, params.displayName, null);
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

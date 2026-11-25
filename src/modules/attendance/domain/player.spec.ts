import { AggregateRoot } from '../../../shared/domain/index.js';
import { PlayerId } from './player-id.js';
import { PlayerType } from './player-type.js';

class Player implements AggregateRoot<PlayerId> {
  private constructor(
    readonly id: PlayerId,
    readonly groupId: string,
    private _displayName: string,
    private _lineUserId: string | null,
  ) {}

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

describe('Player', () => {
  it('create member', () => {
    const player = Player.createMember({
      id: PlayerId.of('P1'),
      groupId: 'G1',
      displayName: 'Kai',
      lineUserId: 'U1',
      now: new Date(),
    });

    expect(player.id.value).toBe('P1');
    expect(player.groupId).toBe('G1');
    expect(player.displayName).toBe('Kai');
    expect(player.lineUserId).toBe('U1');
    expect(player.type).toBe('member');
  });

  it('create guest', () => {
    const player = Player.createGuest({
      id: PlayerId.of('P1'),
      groupId: 'G1',
      displayName: 'Kai',
      now: new Date(),
    });

    expect(player.id.value).toBe('P1');
    expect(player.groupId).toBe('G1');
    expect(player.displayName).toBe('Kai');
    expect(player.lineUserId).toBe(null);
    expect(player.type).toBe('guest');
  });
});

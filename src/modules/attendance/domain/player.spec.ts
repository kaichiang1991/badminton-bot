import { PlayerId } from './player-id.js';
import { Player } from './player.js';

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

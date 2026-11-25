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

  describe('validation', () => {
    const now = new Date('2026-11-25T04:00:00Z');
    const member = (overrides: Partial<Parameters<typeof Player.createMember>[0]> = {}) =>
      Player.createMember({
        id: PlayerId.of('P1'),
        groupId: 'G1',
        displayName: 'Kai',
        lineUserId: 'U1',
        now,
        ...overrides,
      });
    const guest = (overrides: Partial<Parameters<typeof Player.createGuest>[0]> = {}) =>
      Player.createGuest({
        id: PlayerId.of('P1'),
        groupId: 'G1',
        displayName: 'Kai',
        now,
        ...overrides,
      });

    it('trims displayName', () => {
      expect(member({ displayName: '  Kai  ' }).displayName).toBe('Kai');
      expect(guest({ displayName: '  Kai  ' }).displayName).toBe('Kai');
    });

    it.each(['', '   '])('rejects blank displayName %j', (displayName) => {
      expect(() => member({ displayName })).toThrow('displayName cannot be empty');
      expect(() => guest({ displayName })).toThrow('displayName cannot be empty');
    });

    it.each(['', '   '])('rejects blank groupId %j', (groupId) => {
      expect(() => member({ groupId })).toThrow('groupId cannot be empty');
      expect(() => guest({ groupId })).toThrow('groupId cannot be empty');
    });

    it.each(['', '   '])('rejects blank lineUserId %j for a member', (lineUserId) => {
      expect(() => member({ lineUserId })).toThrow('lineUserId cannot be empty');
    });
  });
});

import { PlayerCreated, PlayerLinkedToLine } from './player-events.js';
import { PlayerId } from './player-id.js';
import { Player } from './player.js';

describe('Player', () => {
  const now = new Date('2026-11-25T04:00:00Z');

  it('create member', () => {
    const player = Player.createMember({
      id: PlayerId.of('P1'),
      groupId: 'G1',
      displayName: 'Kai',
      lineUserId: 'U1',
      now,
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
      now,
    });

    expect(player.id.value).toBe('P1');
    expect(player.groupId).toBe('G1');
    expect(player.displayName).toBe('Kai');
    expect(player.lineUserId).toBeNull();
    expect(player.type).toBe('guest');
  });

  it('restores a member', () => {
    const player = Player.restore({
      id: PlayerId.of('P1'),
      groupId: 'G1',
      displayName: 'Kai',
      lineUserId: 'U1',
    });

    expect(player.id.value).toBe('P1');
    expect(player.groupId).toBe('G1');
    expect(player.displayName).toBe('Kai');
    expect(player.lineUserId).toBe('U1');
    expect(player.type).toBe('member');
    expect(player.pullEvents()).toEqual([]);
  });

  it('restores a guest', () => {
    const player = Player.restore({
      id: PlayerId.of('P2'),
      groupId: 'G1',
      displayName: '小明',
      lineUserId: null,
    });

    expect(player.lineUserId).toBeNull();
    expect(player.type).toBe('guest');
    expect(player.pullEvents()).toEqual([]);
  });

  describe('link LINE user', () => {
    const guest = () =>
      Player.restore({
        id: PlayerId.of('P1'),
        groupId: 'G1',
        displayName: 'Kai',
        lineUserId: null,
      });

    it('links a guest and records PlayerLinkedToLine', () => {
      const player = guest();

      player.linkLineUser('U1', now);

      expect(player.lineUserId).toBe('U1');
      expect(player.type).toBe('member');
      const events = player.pullEvents();
      expect(events).toHaveLength(1);
      expect(events[0]).toBeInstanceOf(PlayerLinkedToLine);
      expect(events[0]).toMatchObject({
        playerId: 'P1',
        lineUserId: 'U1',
        occurredAt: now,
      });
    });

    it('rejects a player already linked to a LINE account', () => {
      const player = guest();
      player.linkLineUser('U1', now);

      expect(() => player.linkLineUser('U2', now)).toThrow(
        'Player is already linked to a LINE account',
      );
      expect(player.lineUserId).toBe('U1');
    });

    it.each(['', '   '])('rejects blank lineUserId %j', (lineUserId) => {
      const player = guest();

      expect(() => player.linkLineUser(lineUserId, now)).toThrow(
        'lineUserId cannot be empty',
      );
      expect(player.type).toBe('guest');
      expect(player.pullEvents()).toEqual([]);
    });
  });

  describe('events', () => {
    it('records PlayerCreated when creating a member', () => {
      const player = Player.createMember({
        id: PlayerId.of('P1'),
        groupId: 'G1',
        displayName: 'Kai',
        lineUserId: 'U1',
        now,
      });

      const events = player.pullEvents();
      expect(events).toHaveLength(1);
      expect(events[0]).toBeInstanceOf(PlayerCreated);
      expect(events[0]).toMatchObject({
        playerId: 'P1',
        groupId: 'G1',
        playerType: 'member',
        occurredAt: now,
      });
    });

    it('records PlayerCreated when creating a guest', () => {
      const player = Player.createGuest({
        id: PlayerId.of('P2'),
        groupId: 'G1',
        displayName: '小明',
        now,
      });

      const events = player.pullEvents();
      expect(events).toHaveLength(1);
      expect(events[0]).toBeInstanceOf(PlayerCreated);
      expect(events[0]).toMatchObject({
        playerId: 'P2',
        groupId: 'G1',
        playerType: 'guest',
        occurredAt: now,
      });
    });

    it('clears events once pulled', () => {
      const player = Player.createGuest({
        id: PlayerId.of('P2'),
        groupId: 'G1',
        displayName: '小明',
        now,
      });

      player.pullEvents();
      expect(player.pullEvents()).toEqual([]);
    });
  });

  describe('validation', () => {
    const member = (
      overrides: Partial<Parameters<typeof Player.createMember>[0]> = {},
    ) =>
      Player.createMember({
        id: PlayerId.of('P1'),
        groupId: 'G1',
        displayName: 'Kai',
        lineUserId: 'U1',
        now,
        ...overrides,
      });
    const guest = (
      overrides: Partial<Parameters<typeof Player.createGuest>[0]> = {},
    ) =>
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
      expect(() => member({ displayName })).toThrow(
        'displayName cannot be empty',
      );
      expect(() => guest({ displayName })).toThrow(
        'displayName cannot be empty',
      );
    });

    it.each(['', '   '])('rejects blank groupId %j', (groupId) => {
      expect(() => member({ groupId })).toThrow('groupId cannot be empty');
      expect(() => guest({ groupId })).toThrow('groupId cannot be empty');
    });

    it.each(['', '   '])(
      'rejects blank lineUserId %j for a member',
      (lineUserId) => {
        expect(() => member({ lineUserId })).toThrow(
          'lineUserId cannot be empty',
        );
      },
    );
  });
});

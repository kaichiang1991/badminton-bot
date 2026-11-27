import { PlayerCreated, PlayerLinkedToLine } from './player-events.js';
import { PlayerId } from './player-id.js';
import { Player } from './player.js';

describe('Player', () => {
  const now = new Date('2026-11-25T04:00:00Z');

  it('creates a player with a LINE user', () => {
    const player = Player.createWithLineUser({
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
  });

  it('creates a player by name', () => {
    const player = Player.createByName({
      id: PlayerId.of('P1'),
      groupId: 'G1',
      displayName: 'Kai',
      now,
    });

    expect(player.id.value).toBe('P1');
    expect(player.groupId).toBe('G1');
    expect(player.displayName).toBe('Kai');
    expect(player.lineUserId).toBeNull();
  });

  it('restores a player with a LINE user', () => {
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
    expect(player.pullEvents()).toEqual([]);
  });

  it('restores a player without a LINE user', () => {
    const player = Player.restore({
      id: PlayerId.of('P2'),
      groupId: 'G1',
      displayName: '小明',
      lineUserId: null,
    });

    expect(player.lineUserId).toBeNull();
    expect(player.pullEvents()).toEqual([]);
  });

  describe('link LINE user', () => {
    const unlinked = () =>
      Player.restore({
        id: PlayerId.of('P1'),
        groupId: 'G1',
        displayName: 'Kai',
        lineUserId: null,
      });

    it('links a player and records PlayerLinkedToLine', () => {
      const player = unlinked();

      player.linkLineUser('U1', now);

      expect(player.lineUserId).toBe('U1');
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
      const player = unlinked();
      player.linkLineUser('U1', now);

      expect(() => player.linkLineUser('U2', now)).toThrow(
        'Player is already linked to a LINE account',
      );
      expect(player.lineUserId).toBe('U1');
    });

    it.each(['', '   '])('rejects blank lineUserId %j', (lineUserId) => {
      const player = unlinked();

      expect(() => player.linkLineUser(lineUserId, now)).toThrow(
        'lineUserId cannot be empty',
      );
      expect(player.lineUserId).toBeNull();
      expect(player.pullEvents()).toEqual([]);
    });
  });

  describe('events', () => {
    it('records PlayerCreated when creating with a LINE user', () => {
      const player = Player.createWithLineUser({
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
        occurredAt: now,
      });
    });

    it('records PlayerCreated when creating by name', () => {
      const player = Player.createByName({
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
        occurredAt: now,
      });
    });

    it('clears events once pulled', () => {
      const player = Player.createByName({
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
    const withLineUser = (
      overrides: Partial<Parameters<typeof Player.createWithLineUser>[0]> = {},
    ) =>
      Player.createWithLineUser({
        id: PlayerId.of('P1'),
        groupId: 'G1',
        displayName: 'Kai',
        lineUserId: 'U1',
        now,
        ...overrides,
      });
    const byName = (
      overrides: Partial<Parameters<typeof Player.createByName>[0]> = {},
    ) =>
      Player.createByName({
        id: PlayerId.of('P1'),
        groupId: 'G1',
        displayName: 'Kai',
        now,
        ...overrides,
      });

    it('trims displayName', () => {
      expect(withLineUser({ displayName: '  Kai  ' }).displayName).toBe('Kai');
      expect(byName({ displayName: '  Kai  ' }).displayName).toBe('Kai');
    });

    it.each(['', '   '])('rejects blank displayName %j', (displayName) => {
      expect(() => withLineUser({ displayName })).toThrow(
        'displayName cannot be empty',
      );
      expect(() => byName({ displayName })).toThrow(
        'displayName cannot be empty',
      );
    });

    it.each(['', '   '])('rejects blank groupId %j', (groupId) => {
      expect(() => withLineUser({ groupId })).toThrow('groupId cannot be empty');
      expect(() => byName({ groupId })).toThrow('groupId cannot be empty');
    });

    it.each(['', '   '])(
      'rejects blank lineUserId %j when creating with a LINE user',
      (lineUserId) => {
        expect(() => withLineUser({ lineUserId })).toThrow(
          'lineUserId cannot be empty',
        );
      },
    );
  });
});

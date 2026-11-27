import { Player } from '../domain/player.js';
import { PlayerId } from '../domain/player-id.js';
import { InMemoryPlayerRepository } from './in-memory-player.repository.js';

const member = (
  p: { id?: string; groupId?: string; name?: string; lineUserId?: string } = {},
) =>
  Player.restore({
    id: PlayerId.of(p.id ?? 'P1'),
    groupId: p.groupId ?? 'G1',
    displayName: p.name ?? '小明',
    lineUserId: p.lineUserId ?? 'L1',
  });

const guest = (p: { id?: string; groupId?: string; name?: string } = {}) =>
  Player.restore({
    id: PlayerId.of(p.id ?? 'P2'),
    groupId: p.groupId ?? 'G1',
    displayName: p.name ?? '小華',
    lineUserId: null,
  });

describe('InMemoryPlayerRepository', () => {
  describe('findByGroupAndLineUserId', () => {
    it('returns null when the repository is empty', async () => {
      const repository = InMemoryPlayerRepository.empty();

      expect(await repository.findByGroupAndLineUserId('G1', 'L1')).toBeNull();
    });

    it('finds the member by group and lineUserId', async () => {
      const player = member();
      const repository = InMemoryPlayerRepository.with(player);

      expect(await repository.findByGroupAndLineUserId('G1', 'L1')).toBe(
        player,
      );
    });

    it('returns null for the same lineUserId in another group', async () => {
      const repository = InMemoryPlayerRepository.with(
        member({ groupId: 'G1' }),
      );

      expect(await repository.findByGroupAndLineUserId('G2', 'L1')).toBeNull();
    });

    it('picks the player of the requested group when the LINE user is in two groups', async () => {
      const inG1 = member({ id: 'P1', groupId: 'G1' });
      const inG2 = member({ id: 'P9', groupId: 'G2' });
      const repository = InMemoryPlayerRepository.with(inG1, inG2);

      expect(await repository.findByGroupAndLineUserId('G2', 'L1')).toBe(inG2);
    });
  });

  describe('findUnlinkedByName', () => {
    it('finds the unlinked player by group and name', async () => {
      const player = guest({ name: '小華' });
      const repository = InMemoryPlayerRepository.with(player);

      expect(await repository.findUnlinkedByName('G1', '小華')).toBe(player);
    });

    it('returns null for the same name in another group', async () => {
      const repository = InMemoryPlayerRepository.with(
        guest({ groupId: 'G1', name: '小華' }),
      );

      expect(await repository.findUnlinkedByName('G2', '小華')).toBeNull();
    });

    it('ignores a player with the same name who is linked to LINE', async () => {
      const repository = InMemoryPlayerRepository.with(
        member({ name: '小明' }),
      );

      expect(await repository.findUnlinkedByName('G1', '小明')).toBeNull();
    });

    it('requires an exact name match', async () => {
      const repository = InMemoryPlayerRepository.with(guest({ name: '小華' }));

      expect(await repository.findUnlinkedByName('G1', '小')).toBeNull();
      expect(await repository.findUnlinkedByName('G1', '小華華')).toBeNull();
    });
  });

  describe('findAllByIds', () => {
    it('finds every player whose id is given', async () => {
      const a = member();
      const b = guest();
      const repository = InMemoryPlayerRepository.with(a, b);

      const found = await repository.findAllByIds([a.id, b.id]);

      expect(found).toHaveLength(2);
      expect(found).toEqual(expect.arrayContaining([a, b]));
    });

    it('matches by value, not by PlayerId instance', async () => {
      const player = member({ id: 'P1' });
      const repository = InMemoryPlayerRepository.with(player);

      expect(await repository.findAllByIds([PlayerId.of('P1')])).toEqual([
        player,
      ]);
    });

    it('skips ids that do not exist', async () => {
      const player = member({ id: 'P1' });
      const repository = InMemoryPlayerRepository.with(player);

      expect(
        await repository.findAllByIds([PlayerId.of('P1'), PlayerId.of('P404')]),
      ).toEqual([player]);
    });

    it('leaves out players whose id is not given', async () => {
      const repository = InMemoryPlayerRepository.with(member(), guest());

      expect(await repository.findAllByIds([PlayerId.of('P2')])).toHaveLength(
        1,
      );
    });

    it('returns an empty array for no ids', async () => {
      const repository = InMemoryPlayerRepository.with(member());

      expect(await repository.findAllByIds([])).toEqual([]);
    });
  });

  describe('save', () => {
    it('makes a saved player findable', async () => {
      const repository = InMemoryPlayerRepository.empty();
      const player = member();

      await repository.save(player);

      expect(await repository.findByGroupAndLineUserId('G1', 'L1')).toBe(
        player,
      );
    });

    it('overwrites the player with the same id instead of adding another', async () => {
      // guest 加入群組後綁定 LINE：同一個 PlayerId，存的是新的物件
      const repository = InMemoryPlayerRepository.with(
        guest({ id: 'P2', name: '小華' }),
      );
      const linked = guest({ id: 'P2', name: '小華' });
      linked.linkLineUser('L2', new Date('2026-11-23T04:00:00Z'));

      await repository.save(linked);

      expect(await repository.findUnlinkedByName('G1', '小華')).toBeNull();
      expect(await repository.findByGroupAndLineUserId('G1', 'L2')).toBe(
        linked,
      );
    });
  });
});

import {
  createTestPrisma,
  truncateAll,
} from '../../../../test/int/test-database.js';
import { Player } from '../domain/player.js';
import { PlayerId } from '../domain/player-id.js';
import { PrismaPlayerRepository } from './prisma-player.repository.js';

const linked = (
  p: { id?: string; groupId?: string; name?: string; lineUserId?: string } = {},
) =>
  Player.restore({
    id: PlayerId.of(p.id ?? 'P1'),
    groupId: p.groupId ?? 'G1',
    displayName: p.name ?? '小明',
    lineUserId: p.lineUserId ?? 'L1',
  });

const unlinked = (p: { id?: string; groupId?: string; name?: string } = {}) =>
  Player.restore({
    id: PlayerId.of(p.id ?? 'P2'),
    groupId: p.groupId ?? 'G1',
    displayName: p.name ?? '小華',
    lineUserId: null,
  });

/** 從 DB 讀回來的是新的物件，所以比欄位，不比參考 */
const fieldsOf = (player: Player | null) =>
  player && {
    id: player.id.value,
    groupId: player.groupId,
    displayName: player.displayName,
    lineUserId: player.lineUserId,
  };

describe('PrismaPlayerRepository', () => {
  const prisma = createTestPrisma();
  const repository = new PrismaPlayerRepository(prisma);

  beforeEach(async () => {
    await truncateAll(prisma);
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  describe('save', () => {
    it('stores a new player with every field', async () => {
      await repository.save(linked());

      expect(
        fieldsOf(await repository.findByGroupAndLineUserId('G1', 'L1')),
      ).toEqual({
        id: 'P1',
        groupId: 'G1',
        displayName: '小明',
        lineUserId: 'L1',
      });
    });

    it('stores a player without a LINE account', async () => {
      await repository.save(unlinked());

      expect(
        fieldsOf(await repository.findUnlinkedByName('G1', '小華')),
      ).toEqual({
        id: 'P2',
        groupId: 'G1',
        displayName: '小華',
        lineUserId: null,
      });
    });

    it('updates the player with the same id instead of adding another', async () => {
      await repository.save(unlinked({ id: 'P2', name: '小華' }));
      const player = (await repository.findUnlinkedByName('G1', '小華'))!;
      player.linkLineUser('L2', new Date('2026-11-23T04:00:00Z'));

      await repository.save(player);

      expect(await repository.findUnlinkedByName('G1', '小華')).toBeNull();
      expect(
        fieldsOf(await repository.findByGroupAndLineUserId('G1', 'L2')),
      ).toEqual({
        id: 'P2',
        groupId: 'G1',
        displayName: '小華',
        lineUserId: 'L2',
      });
      expect(await prisma.player.count()).toBe(1);
    });

    it('restores a player without recording domain events', async () => {
      await repository.save(linked());

      const found = await repository.findByGroupAndLineUserId('G1', 'L1');

      expect(found?.pullEvents()).toEqual([]);
    });
  });

  describe('findByGroupAndLineUserId', () => {
    it('returns null when there is no such player', async () => {
      expect(await repository.findByGroupAndLineUserId('G1', 'L1')).toBeNull();
    });

    it('returns null for the same lineUserId in another group', async () => {
      await repository.save(linked({ groupId: 'G1' }));

      expect(await repository.findByGroupAndLineUserId('G2', 'L1')).toBeNull();
    });

    it('picks the player of the requested group when the LINE user is in two groups', async () => {
      await repository.save(linked({ id: 'P1', groupId: 'G1' }));
      await repository.save(linked({ id: 'P9', groupId: 'G2' }));

      const found = await repository.findByGroupAndLineUserId('G2', 'L1');

      expect(found?.id.value).toBe('P9');
    });
  });

  describe('findUnlinkedByName', () => {
    it('returns null for the same name in another group', async () => {
      await repository.save(unlinked({ groupId: 'G1', name: '小華' }));

      expect(await repository.findUnlinkedByName('G2', '小華')).toBeNull();
    });

    it('ignores a player with the same name who is linked to LINE', async () => {
      await repository.save(linked({ name: '小明' }));

      expect(await repository.findUnlinkedByName('G1', '小明')).toBeNull();
    });

    it('requires an exact name match', async () => {
      await repository.save(unlinked({ name: '小華' }));

      expect(await repository.findUnlinkedByName('G1', '小')).toBeNull();
      expect(await repository.findUnlinkedByName('G1', '小華華')).toBeNull();
    });
  });

  describe('findAllByIds', () => {
    it('finds every player whose id is given', async () => {
      await repository.save(linked({ id: 'P1' }));
      await repository.save(unlinked({ id: 'P2' }));
      await repository.save(unlinked({ id: 'P3', name: '阿強' }));

      const found = await repository.findAllByIds([
        PlayerId.of('P1'),
        PlayerId.of('P2'),
      ]);

      expect(found.map((p) => p.id.value).sort()).toEqual(['P1', 'P2']);
    });

    it('skips ids that do not exist', async () => {
      await repository.save(linked({ id: 'P1' }));

      const found = await repository.findAllByIds([
        PlayerId.of('P1'),
        PlayerId.of('P404'),
      ]);

      expect(found.map((p) => p.id.value)).toEqual(['P1']);
    });

    it('returns an empty array for no ids', async () => {
      await repository.save(linked());

      expect(await repository.findAllByIds([])).toEqual([]);
    });
  });

  describe('database constraints', () => {
    it('rejects a second player for the same LINE account in the same group', async () => {
      await repository.save(linked({ id: 'P1', lineUserId: 'L1' }));

      await expect(
        repository.save(linked({ id: 'P9', lineUserId: 'L1' })),
      ).rejects.toMatchObject({ code: 'P2002' });
    });

    it('rejects a second unlinked player with the same name in the same group', async () => {
      await repository.save(unlinked({ id: 'P2', name: '小華' }));

      await expect(
        repository.save(unlinked({ id: 'P9', name: '小華' })),
      ).rejects.toMatchObject({ code: 'P2002' });
    });

    it('allows an unlinked player to share a name with a linked player', async () => {
      await repository.save(linked({ id: 'P1', name: '小明' }));

      await repository.save(unlinked({ id: 'P2', name: '小明' }));

      expect(await prisma.player.count()).toBe(2);
    });

    it('allows the same unlinked name in different groups', async () => {
      await repository.save(
        unlinked({ id: 'P2', groupId: 'G1', name: '小華' }),
      );

      await repository.save(
        unlinked({ id: 'P9', groupId: 'G2', name: '小華' }),
      );

      expect(await prisma.player.count()).toBe(2);
    });
  });
});

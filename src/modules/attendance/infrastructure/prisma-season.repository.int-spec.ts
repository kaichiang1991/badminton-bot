import {
  createTestPrisma,
  truncateAll,
} from '../../../../test/int/test-database.js';
import { PlayerId } from '../domain/player-id.js';
import { Season } from '../domain/season.js';
import { SeasonId } from '../domain/season-id.js';
import { WeekOf } from '../domain/week-of.js';
import { PrismaSeasonRepository } from './prisma-season.repository.js';

const NOW = new Date('2026-11-23T04:00:00.000Z');

const w = (value: string) => WeekOf.parse(value);
const p = (id: string) => PlayerId.of(id);

/** 預設 W48 開始、3 次 → 最後一場 W50 */
const season = (
  s: {
    id?: string;
    groupId?: string;
    firstWeek?: string;
    count?: number;
    members?: string[];
    paused?: string[];
  } = {},
) =>
  Season.restore({
    id: SeasonId.of(s.id ?? 'S1'),
    groupId: s.groupId ?? 'G1',
    firstWeek: w(s.firstWeek ?? '2026-W48'),
    count: s.count ?? 3,
    memberIds: (s.members ?? []).map(p),
    pausedWeeks: (s.paused ?? []).map(w),
  });

/** 從 DB 讀回來的是新的物件，所以比欄位，不比參考 */
const fieldsOf = (found: Season | null) =>
  found && {
    id: found.id.value,
    groupId: found.groupId,
    firstWeek: found.firstWeek.toString(),
    count: found.count,
    memberIds: found.memberIds.map(String),
    pausedWeeks: found.pausedWeeks.map(String),
  };

describe('PrismaSeasonRepository', () => {
  const prisma = createTestPrisma();
  const repository = new PrismaSeasonRepository(prisma);

  /** season_members.player_id 有 FK，成員要先存在 */
  const givenPlayers = (...ids: string[]) =>
    prisma.player.createMany({
      data: ids.map((id) => ({ id, groupId: 'G1', displayName: `name-${id}` })),
    });

  beforeEach(async () => {
    await truncateAll(prisma);
    await givenPlayers('P1', 'P2', 'P3', 'P4');
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  describe('findCurrent', () => {
    it('returns null when there is no season', async () => {
      expect(await repository.findCurrent('G1', w('2026-W48'))).toBeNull();
    });

    it('returns null for a season of another group', async () => {
      await repository.save(season({ groupId: 'G2' }));

      expect(await repository.findCurrent('G1', w('2026-W48'))).toBeNull();
    });

    it.each(['2026-W47', '2026-W48', '2026-W49', '2026-W50'])(
      'finds the season when the current week is %s (before start, in season, last week)',
      async (currentWeek) => {
        await repository.save(season());

        const found = await repository.findCurrent('G1', w(currentWeek));

        expect(found?.id.value).toBe('S1');
      },
    );

    it('returns null after the last week', async () => {
      await repository.save(season());

      expect(await repository.findCurrent('G1', w('2026-W51'))).toBeNull();
    });

    it('uses the derived lastWeek, so a pause keeps the season current longer', async () => {
      // W49 暫停 → 最後一場延到 W51
      await repository.save(season({ paused: ['2026-W49'] }));

      const found = await repository.findCurrent('G1', w('2026-W51'));

      expect(found?.id.value).toBe('S1');
    });

    it('finds the season when the current week is paused', async () => {
      // 暫停週仍在季內：use case 要拿到季才知道「這週暫停」
      await repository.save(season({ paused: ['2026-W49'] }));

      const found = await repository.findCurrent('G1', w('2026-W49'));

      expect(found?.id.value).toBe('S1');
    });

    it('skips an ended season and finds the current one in the same group', async () => {
      await repository.save(season({ id: 'S0', firstWeek: '2026-W40' }));
      await repository.save(season({ id: 'S1', firstWeek: '2026-W48' }));

      const found = await repository.findCurrent('G1', w('2026-W48'));

      expect(found?.id.value).toBe('S1');
    });

    it('restores a season without recording domain events', async () => {
      await repository.save(season({ members: ['P1'] }));

      const found = await repository.findCurrent('G1', w('2026-W48'));

      expect(found?.pullEvents()).toEqual([]);
    });
  });

  describe('save', () => {
    it('stores a new season with every field', async () => {
      await repository.save(
        season({
          id: 'S1',
          groupId: 'G1',
          firstWeek: '2026-W48',
          count: 12,
          members: ['P1', 'P2'],
          paused: ['2026-W50'],
        }),
      );

      expect(
        fieldsOf(await repository.findCurrent('G1', w('2026-W48'))),
      ).toEqual({
        id: 'S1',
        groupId: 'G1',
        firstWeek: '2026-W48',
        count: 12,
        memberIds: ['P1', 'P2'],
        pausedWeeks: ['2026-W50'],
      });
    });

    it('stores a season opened through the domain factory', async () => {
      await repository.save(
        Season.open({
          id: SeasonId.of('S1'),
          groupId: 'G1',
          firstWeek: w('2026-W48'),
          count: 3,
          now: NOW,
        }),
      );

      expect(
        fieldsOf(await repository.findCurrent('G1', w('2026-W48'))),
      ).toEqual({
        id: 'S1',
        groupId: 'G1',
        firstWeek: '2026-W48',
        count: 3,
        memberIds: [],
        pausedWeeks: [],
      });
    });

    it('keeps the order in which members joined', async () => {
      // 故意不照 id 的字母順序
      await repository.save(season({ members: ['P3', 'P1', 'P2'] }));

      const found = await repository.findCurrent('G1', w('2026-W48'));

      expect(found?.memberIds.map(String)).toEqual(['P3', 'P1', 'P2']);
    });

    it('adds a member when a saved season is saved again', async () => {
      await repository.save(season({ members: ['P1'] }));
      const found = (await repository.findCurrent('G1', w('2026-W48')))!;
      found.addMember(p('P2'), NOW);

      await repository.save(found);

      const saved = await repository.findCurrent('G1', w('2026-W48'));
      expect(saved?.memberIds.map(String)).toEqual(['P1', 'P2']);
      expect(await prisma.season.count()).toBe(1);
    });

    it('stores a paused week', async () => {
      await repository.save(season());
      const found = (await repository.findCurrent('G1', w('2026-W48')))!;
      found.pause(w('2026-W49'), w('2026-W48'), NOW);

      await repository.save(found);

      const saved = await repository.findCurrent('G1', w('2026-W48'));
      expect(saved?.pausedWeeks.map(String)).toEqual(['2026-W49']);
    });

    it('removes a resumed week', async () => {
      await repository.save(season({ paused: ['2026-W49', '2026-W50'] }));
      const found = (await repository.findCurrent('G1', w('2026-W48')))!;
      found.resume(w('2026-W49'), w('2026-W48'), NOW);

      await repository.save(found);

      const saved = await repository.findCurrent('G1', w('2026-W48'));
      expect(saved?.pausedWeeks.map(String)).toEqual(['2026-W50']);
    });

    it('keeps the members of different seasons apart', async () => {
      await repository.save(
        season({ id: 'S0', firstWeek: '2026-W40', members: ['P1', 'P2'] }),
      );
      await repository.save(
        season({ id: 'S1', firstWeek: '2026-W48', members: ['P2', 'P3'] }),
      );

      const found = await repository.findCurrent('G1', w('2026-W48'));

      expect(found?.memberIds.map(String)).toEqual(['P2', 'P3']);
      expect(await prisma.seasonMember.count()).toBe(4);
    });
  });

  describe('transaction', () => {
    it('keeps the previous members when saving fails halfway', async () => {
      await repository.save(season({ members: ['P1'] }));
      const found = (await repository.findCurrent('G1', w('2026-W48')))!;
      // P404 不在 players：寫成員時違反 FK，這時原本的成員已經被刪掉
      found.addMember(p('P404'), NOW);

      await expect(repository.save(found)).rejects.toThrow();

      const saved = await repository.findCurrent('G1', w('2026-W48'));
      expect(saved?.memberIds.map(String)).toEqual(['P1']);
    });

    it('does not create the season when saving a new one fails', async () => {
      await expect(
        repository.save(season({ members: ['P404'] })),
      ).rejects.toThrow();

      expect(await prisma.season.count()).toBe(0);
    });
  });
});

import {
  createTestPrisma,
  truncateAll,
} from '../../../../test/int/test-database.js';
import { PlayerId } from '../domain/player-id.js';
import { SessionId } from '../domain/session-id.js';
import { Session } from '../domain/session.js';
import { WeekOf } from '../domain/week-of.js';
import { PrismaSessionRepository } from './prisma-session.repository.js';

const T0 = new Date('2026-11-23T04:00:00.000Z');
const T1 = new Date('2026-11-23T05:00:00.000Z');
const T2 = new Date('2026-11-23T06:00:00.000Z');

const sessionIdOf = (groupId = 'G1', week = '2026-W48') =>
  SessionId.of(groupId, WeekOf.parse(week));

const p = (id: string) => PlayerId.of(id);

const rosterOf = (session: Session | null) =>
  session?.roster.map((a) => [a.id.value, a.registeredAt.toISOString()]);

const idsOf = (session: Session | null) =>
  session?.roster.map((a) => a.id.value);

describe('PrismaSessionRepository', () => {
  const prisma = createTestPrisma();
  const repository = new PrismaSessionRepository(prisma);

  /** attendances.player_id 有 FK，報名的人要先存在 */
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

  describe('findById', () => {
    it('returns null when there is no such session', async () => {
      expect(await repository.findById(sessionIdOf())).toBeNull();
    });

    it('returns null for another week of the same group', async () => {
      await repository.save(Session.open(sessionIdOf('G1', '2026-W48'), T0));

      expect(
        await repository.findById(sessionIdOf('G1', '2026-W49')),
      ).toBeNull();
    });

    it('returns null for the same week of another group', async () => {
      await repository.save(Session.open(sessionIdOf('G1', '2026-W48'), T0));

      expect(
        await repository.findById(sessionIdOf('G2', '2026-W48')),
      ).toBeNull();
    });

    it('restores the session id', async () => {
      await repository.save(Session.open(sessionIdOf('G1', '2026-W48'), T0));

      const found = await repository.findById(sessionIdOf('G1', '2026-W48'));

      expect(found?.id.equals(sessionIdOf('G1', '2026-W48'))).toBe(true);
    });

    it('restores a session without recording domain events', async () => {
      await repository.save(Session.open(sessionIdOf(), T0, [p('P1')]));

      const found = await repository.findById(sessionIdOf());

      expect(found?.pullEvents()).toEqual([]);
    });
  });

  describe('save', () => {
    it('stores a session with an empty roster', async () => {
      await repository.save(Session.open(sessionIdOf(), T0));

      expect(rosterOf(await repository.findById(sessionIdOf()))).toEqual([]);
    });

    it('stores each attendance with its player and registration time', async () => {
      const session = Session.open(sessionIdOf(), T0);
      session.register(p('P1'), T1);
      session.register(p('P2'), T2);

      await repository.save(session);

      expect(rosterOf(await repository.findById(sessionIdOf()))).toEqual([
        ['P1', T1.toISOString()],
        ['P2', T2.toISOString()],
      ]);
    });

    it('keeps the insertion order of attendances registered at the same time', async () => {
      // 季租成員開場時一次報名，registeredAt 都一樣；故意不照 id 的字母順序
      const session = Session.open(sessionIdOf(), T0, [
        p('P3'),
        p('P1'),
        p('P2'),
      ]);

      await repository.save(session);

      expect(idsOf(await repository.findById(sessionIdOf()))).toEqual([
        'P3',
        'P1',
        'P2',
      ]);
    });

    it('orders by registration time before insertion order', async () => {
      const session = Session.open(sessionIdOf(), T0);
      session.register(p('P1'), T2);
      session.register(p('P2'), T1);

      await repository.save(session);

      expect(idsOf(await repository.findById(sessionIdOf()))).toEqual([
        'P2',
        'P1',
      ]);
    });

    it('adds a new attendance when a saved session is saved again', async () => {
      await repository.save(Session.open(sessionIdOf(), T0, [p('P1')]));
      const session = (await repository.findById(sessionIdOf()))!;
      session.register(p('P2'), T1);

      await repository.save(session);

      expect(idsOf(await repository.findById(sessionIdOf()))).toEqual([
        'P1',
        'P2',
      ]);
      expect(await prisma.session.count()).toBe(1);
    });

    it('removes a canceled attendance', async () => {
      await repository.save(
        Session.open(sessionIdOf(), T0, [p('P1'), p('P2'), p('P3')]),
      );
      const session = (await repository.findById(sessionIdOf()))!;
      session.cancel(p('P2'), T1);

      await repository.save(session);

      expect(idsOf(await repository.findById(sessionIdOf()))).toEqual([
        'P1',
        'P3',
      ]);
    });

    it('moves a player who cancels and registers again to the end', async () => {
      await repository.save(
        Session.open(sessionIdOf(), T0, [p('P1'), p('P2'), p('P3')]),
      );
      const session = (await repository.findById(sessionIdOf()))!;
      session.cancel(p('P1'), T1);
      session.register(p('P1'), T2);

      await repository.save(session);

      expect(rosterOf(await repository.findById(sessionIdOf()))).toEqual([
        ['P2', T0.toISOString()],
        ['P3', T0.toISOString()],
        ['P1', T2.toISOString()],
      ]);
    });

    it('keeps the order of same-time attendances after one of them cancels', async () => {
      await repository.save(
        Session.open(sessionIdOf(), T0, [p('P3'), p('P1'), p('P2')]),
      );
      const session = (await repository.findById(sessionIdOf()))!;
      session.cancel(p('P1'), T1);
      session.register(p('P4'), T0);

      await repository.save(session);

      expect(idsOf(await repository.findById(sessionIdOf()))).toEqual([
        'P3',
        'P2',
        'P4',
      ]);
    });

    it('keeps sessions of different weeks apart', async () => {
      await repository.save(
        Session.open(sessionIdOf('G1', '2026-W48'), T0, [p('P1')]),
      );
      await repository.save(
        Session.open(sessionIdOf('G1', '2026-W49'), T0, [p('P2')]),
      );

      expect(
        idsOf(await repository.findById(sessionIdOf('G1', '2026-W48'))),
      ).toEqual(['P1']);
      expect(
        idsOf(await repository.findById(sessionIdOf('G1', '2026-W49'))),
      ).toEqual(['P2']);
    });

    it('lets the same player attend sessions of different weeks', async () => {
      await repository.save(
        Session.open(sessionIdOf('G1', '2026-W48'), T0, [p('P1')]),
      );

      await repository.save(
        Session.open(sessionIdOf('G1', '2026-W49'), T0, [p('P1')]),
      );

      expect(await prisma.attendance.count()).toBe(2);
    });
  });

  describe('transaction', () => {
    it('keeps the previous roster when saving fails halfway', async () => {
      await repository.save(Session.open(sessionIdOf(), T0, [p('P1')]));
      const session = (await repository.findById(sessionIdOf()))!;
      // P404 不在 players：寫名單時違反 FK，這時原本的報名已經被刪掉
      session.register(p('P404'), T1);

      await expect(repository.save(session)).rejects.toThrow();

      expect(idsOf(await repository.findById(sessionIdOf()))).toEqual(['P1']);
    });

    it('does not create the session when saving a new one fails', async () => {
      const session = Session.open(sessionIdOf(), T0, [p('P404')]);

      await expect(repository.save(session)).rejects.toThrow();

      expect(await repository.findById(sessionIdOf())).toBeNull();
    });
  });
});

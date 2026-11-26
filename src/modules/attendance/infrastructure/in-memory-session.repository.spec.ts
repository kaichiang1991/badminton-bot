import { PlayerId } from '../domain/player-id.js';
import { SessionId } from '../domain/session-id.js';
import { Session } from '../domain/session.js';
import { WeekOf } from '../domain/week-of.js';
import { InMemorySessionRepository } from './in-memory-session.repository.js';

const NOW = new Date('2026-11-23T04:00:00Z');

/** 每次呼叫都建立新的 SessionId 物件：use case 查詢時用的 id 不會是存檔時的同一個物件 */
const sessionIdOf = (groupId = 'G1', week = '2026-W48') =>
  SessionId.of(groupId, WeekOf.parse(week));

const openSession = (groupId?: string, week?: string) =>
  Session.open(sessionIdOf(groupId, week), NOW);

describe('InMemorySessionRepository', () => {
  describe('findById', () => {
    it('returns null when the repository is empty', async () => {
      const repository = InMemorySessionRepository.empty();

      expect(await repository.findById(sessionIdOf())).toBeNull();
    });

    it('finds a session by an equal but different SessionId instance', async () => {
      const repository = InMemorySessionRepository.empty();
      const session = openSession();
      await repository.save(session);

      expect(await repository.findById(sessionIdOf())).toBe(session);
    });

    it('finds a session given through with()', async () => {
      const session = openSession();
      const repository = InMemorySessionRepository.with(session);

      expect(await repository.findById(sessionIdOf())).toBe(session);
    });

    it('returns null for another week of the same group', async () => {
      const repository = InMemorySessionRepository.with(
        openSession('G1', '2026-W48'),
      );

      expect(
        await repository.findById(sessionIdOf('G1', '2026-W49')),
      ).toBeNull();
    });

    it('returns null for the same week of another group', async () => {
      const repository = InMemorySessionRepository.with(
        openSession('G1', '2026-W48'),
      );

      expect(
        await repository.findById(sessionIdOf('G2', '2026-W48')),
      ).toBeNull();
    });
  });

  describe('save', () => {
    it('overwrites the session with the same id', async () => {
      const repository = InMemorySessionRepository.with(openSession());
      const updated = openSession();
      updated.register(PlayerId.of('P1'), NOW);

      await repository.save(updated);

      const found = await repository.findById(sessionIdOf());
      expect(found).toBe(updated);
      expect(found?.roster.map((a) => a.id.value)).toEqual(['P1']);
    });

    it('keeps sessions of different ids apart', async () => {
      const repository = InMemorySessionRepository.empty();
      const w48 = openSession('G1', '2026-W48');
      const w49 = openSession('G1', '2026-W49');

      await repository.save(w48);
      await repository.save(w49);

      expect(await repository.findById(sessionIdOf('G1', '2026-W48'))).toBe(
        w48,
      );
      expect(await repository.findById(sessionIdOf('G1', '2026-W49'))).toBe(
        w49,
      );
    });
  });
});

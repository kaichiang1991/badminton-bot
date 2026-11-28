import { AddSeasonMembersInput } from './add-season-members.input.js';
import { AddSeasonMembersUseCase } from './add-season-members.use-case.js';
import { InMemorySessionRepository } from '../../infrastructure/in-memory-session.repository.js';
import { InMemoryPlayerRepository } from '../../infrastructure/in-memory-player.repository.js';
import { InMemorySeasonRepository } from '../../infrastructure/in-memory-season.repository.js';
import { PlayerIdGenerator } from '../ports/player-id-generator.js';
import { PlayerId } from '../../domain/player-id.js';
import { Player } from '../../domain/player.js';
import { Season } from '../../domain/season.js';
import { SeasonId } from '../../domain/season-id.js';
import { Session } from '../../domain/session.js';
import { SessionId } from '../../domain/session-id.js';
import { Attendance } from '../../domain/attendance.js';
import { WeekOf } from '../../domain/week-of.js';

const NOW = new Date('2026-11-25T04:00:00Z'); // 台北週三 12:00，2026-W48
const EARLIER = new Date('2026-11-24T04:00:00Z'); // 同一週的週二，場次裡原本的人的報名時間
const THURSDAY = new Date('2026-11-25T16:00:00Z'); // UTC 仍是週三，台北已是週四 00:00，2026-W49

const w = (week: string) => WeekOf.parse(week);
const p = (id: string) => PlayerId.of(id);

const lineUser = (lineUserId: string, displayName: string) => ({
  lineUserId,
  displayName,
});

const input = (
  members: Array<{ lineUserId: string; displayName: string }>,
  now: Date = NOW,
) => AddSeasonMembersInput.of('G1', members, now);

/** 已存在的球員。id 用 P7 / P8 / P9，避開 FixedPlayerIdGenerator 會發的 P1、P2… */
const player = (
  id: string,
  overrides: Partial<Parameters<typeof Player.restore>[0]> = {},
): Player =>
  Player.restore({
    id: p(id),
    groupId: 'G1',
    displayName: `Name${id}`,
    lineUserId: `L-${id}`,
    ...overrides,
  });

/** 預設是 2026-W48 ～ W50 的季，NOW 是第一週 */
const seasonWith = (
  overrides: Partial<Parameters<typeof Season.restore>[0]> = {},
): Season =>
  Season.restore({
    id: SeasonId.of('S1'),
    groupId: 'G1',
    firstWeek: w('2026-W48'),
    count: 3,
    memberIds: [],
    pausedWeeks: [],
    ...overrides,
  });

/** 已開的場次，`playerIds` 都在 EARLIER 報名 */
const sessionWith = (week: string, playerIds: string[] = []): Session =>
  Session.restore({
    id: SessionId.of('G1', w(week)),
    attendances: playerIds.map((id) => Attendance.of(p(id), EARLIER)),
  });

class FixedPlayerIdGenerator extends PlayerIdGenerator {
  private seq = 0;
  next() {
    return PlayerId.of(`P${++this.seq}`);
  }
}

const setup = (
  given: { seasons?: Season[]; players?: Player[]; sessions?: Session[] } = {},
) => {
  const seasonRepository = InMemorySeasonRepository.with(
    ...(given.seasons ?? []),
  );
  const playerRepository = InMemoryPlayerRepository.with(
    ...(given.players ?? []),
  );
  const sessionRepository = InMemorySessionRepository.with(
    ...(given.sessions ?? []),
  );
  const playerIdGenerator = new FixedPlayerIdGenerator();
  const useCase = new AddSeasonMembersUseCase(
    seasonRepository,
    playerRepository,
    sessionRepository,
    playerIdGenerator,
  );

  /** 從 repository 讀回來看結果，不直接看傳進去的物件 */
  const memberIds = async (
    groupId = 'G1',
    week = '2026-W48',
  ): Promise<string[]> => {
    const season = await seasonRepository.findCurrent(groupId, w(week));
    return season!.memberIds.map((id) => id.value);
  };
  const rosterIds = async (week = '2026-W48'): Promise<string[] | null> => {
    const session = await sessionRepository.findById(
      SessionId.of('G1', w(week)),
    );
    return session ? session.roster.map((a) => a.id.value) : null;
  };

  return {
    useCase,
    seasonRepository,
    playerRepository,
    sessionRepository,
    playerIdGenerator,
    memberIds,
    rosterIds,
  };
};

describe('AddSeasonMembersUseCase', () => {
  describe('Season', () => {
    it('returns no-season when the group has no season', async () => {
      const { useCase } = setup();

      const result = await useCase.execute(input([lineUser('L1', 'Alice')]));

      expect(result).toEqual({ status: 'no-season' });
    });

    it('returns no-season when the previous season has finished', async () => {
      // W45 ～ W47，NOW 是 W48
      const { useCase } = setup({
        seasons: [seasonWith({ firstWeek: w('2026-W45') })],
      });

      const result = await useCase.execute(input([lineUser('L1', 'Alice')]));

      expect(result).toEqual({ status: 'no-season' });
    });

    it('ignores seasons of other groups', async () => {
      const { useCase, memberIds } = setup({
        seasons: [seasonWith({ groupId: 'G2' })],
      });

      const result = await useCase.execute(input([lineUser('L1', 'Alice')]));

      expect(result).toEqual({ status: 'no-season' });
      expect(await memberIds('G2')).toEqual([]);
    });

    it("adds members to a season that hasn't started yet", async () => {
      const { useCase, memberIds } = setup({
        seasons: [seasonWith({ firstWeek: w('2026-W50') })],
      });

      const result = await useCase.execute(input([lineUser('L1', 'Alice')]));

      expect(result).toEqual({
        status: 'added',
        added: ['Alice'],
        alreadyMembers: [],
      });
      expect(await memberIds()).toEqual(['P1']);
    });

    it('does not create players when there is no season', async () => {
      const { useCase, playerRepository } = setup();

      await useCase.execute(input([lineUser('L1', 'Alice')]));

      expect(
        await playerRepository.findByGroupAndLineUserId('G1', 'L1'),
      ).toBeNull();
    });
  });

  describe('Player', () => {
    it('creates a player with the display name when the line user has no player', async () => {
      const { useCase, playerRepository } = setup({ seasons: [seasonWith()] });

      await useCase.execute(input([lineUser('L1', 'Alice')]));

      expect(
        await playerRepository.findByGroupAndLineUserId('G1', 'L1'),
      ).toMatchObject({
        id: p('P1'),
        groupId: 'G1',
        displayName: 'Alice',
        lineUserId: 'L1',
      });
    });

    it('reuses the existing player and keeps its name', async () => {
      const { useCase, playerRepository, playerIdGenerator, memberIds } = setup(
        {
          seasons: [seasonWith()],
          players: [player('P8', { displayName: 'OldName', lineUserId: 'L1' })],
        },
      );
      const next = vi.spyOn(playerIdGenerator, 'next');

      const result = await useCase.execute(input([lineUser('L1', 'NewName')]));

      expect(result).toEqual({
        status: 'added',
        added: ['OldName'],
        alreadyMembers: [],
      });
      expect(next).not.toHaveBeenCalled();
      expect(await memberIds()).toEqual(['P8']);
      expect(
        await playerRepository.findByGroupAndLineUserId('G1', 'L1'),
      ).toMatchObject({ id: p('P8'), displayName: 'OldName' });
    });

    it('does not link to a walk-in player with the same name', async () => {
      const { useCase, playerRepository, memberIds } = setup({
        seasons: [seasonWith()],
        players: [player('P8', { displayName: 'Alice', lineUserId: null })],
      });

      await useCase.execute(input([lineUser('L1', 'Alice')]));

      expect(await memberIds()).toEqual(['P1']);
      expect(
        await playerRepository.findByGroupAndLineUserId('G1', 'L1'),
      ).toMatchObject({ id: p('P1'), displayName: 'Alice' });
      // 代報建立的 Alice 還是沒綁 LINE 的另一個人
      expect(
        await playerRepository.findUnlinkedByName('G1', 'Alice'),
      ).toMatchObject({ id: p('P8'), lineUserId: null });
    });
  });

  describe('Members', () => {
    it('adds a member and saves the season', async () => {
      const season = seasonWith();
      const { useCase, seasonRepository, memberIds } = setup({
        seasons: [season],
      });
      const save = vi.spyOn(seasonRepository, 'save');

      const result = await useCase.execute(input([lineUser('L1', 'Alice')]));

      expect(result).toEqual({
        status: 'added',
        added: ['Alice'],
        alreadyMembers: [],
      });
      expect(save).toHaveBeenCalledWith(season);
      expect(await memberIds()).toEqual(['P1']);
    });

    it('adds several members in the given order', async () => {
      const { useCase, memberIds } = setup({ seasons: [seasonWith()] });

      const result = await useCase.execute(
        input([
          lineUser('L1', 'Alice'),
          lineUser('L2', 'Bob'),
          lineUser('L3', 'Carol'),
        ]),
      );

      expect(result).toEqual({
        status: 'added',
        added: ['Alice', 'Bob', 'Carol'],
        alreadyMembers: [],
      });
      expect(await memberIds()).toEqual(['P1', 'P2', 'P3']);
    });

    it('skips players who are already members and lists them in alreadyMembers', async () => {
      const { useCase, memberIds } = setup({
        seasons: [seasonWith({ memberIds: [p('P8')] })],
        players: [player('P8', { displayName: 'Member' })],
      });

      const result = await useCase.execute(
        input([lineUser('L-P8', 'Whatever')]),
      );

      expect(result).toEqual({
        status: 'added',
        added: [],
        alreadyMembers: ['Member'],
      });
      expect(await memberIds()).toEqual(['P8']);
    });

    it('adds the others when some are already members', async () => {
      const { useCase, memberIds } = setup({
        seasons: [seasonWith({ memberIds: [p('P8')] })],
        players: [player('P8', { displayName: 'Member' })],
      });

      const result = await useCase.execute(
        input([
          lineUser('L1', 'Alice'),
          lineUser('L-P8', 'Whatever'),
          lineUser('L2', 'Bob'),
        ]),
      );

      expect(result).toEqual({
        status: 'added',
        added: ['Alice', 'Bob'],
        alreadyMembers: ['Member'],
      });
      expect(await memberIds()).toEqual(['P8', 'P1', 'P2']);
    });

    it('returns empty added when everyone is already a member', async () => {
      const { useCase, memberIds } = setup({
        seasons: [seasonWith({ memberIds: [p('P8'), p('P9')] })],
        players: [
          player('P8', { displayName: 'MemberA' }),
          player('P9', { displayName: 'MemberB' }),
        ],
      });

      const result = await useCase.execute(
        input([lineUser('L-P9', 'Whatever'), lineUser('L-P8', 'Whatever')]),
      );

      // alreadyMembers 照 input 的順序，不是加入季的順序
      expect(result).toEqual({
        status: 'added',
        added: [],
        alreadyMembers: ['MemberB', 'MemberA'],
      });
      expect(await memberIds()).toEqual(['P8', 'P9']);
    });
  });

  describe('Current session', () => {
    it('does not open a session when none exists', async () => {
      const { useCase, sessionRepository, rosterIds } = setup({
        seasons: [seasonWith()],
      });
      const save = vi.spyOn(sessionRepository, 'save');

      await useCase.execute(input([lineUser('L1', 'Alice')]));

      expect(await rosterIds()).toBeNull();
      expect(save).not.toHaveBeenCalled();
    });

    it('registers new members at the end of the opened session', async () => {
      const session = sessionWith('2026-W48', ['P7']);
      const { useCase, sessionRepository, rosterIds } = setup({
        seasons: [seasonWith()],
        players: [player('P7')],
        sessions: [session],
      });
      const save = vi.spyOn(sessionRepository, 'save');

      await useCase.execute(
        input([lineUser('L1', 'Alice'), lineUser('L2', 'Bob')]),
      );

      expect(await rosterIds()).toEqual(['P7', 'P1', 'P2']);
      expect(save).toHaveBeenCalledWith(session);
    });

    it('skips new members who are already in the session', async () => {
      // P8 自己 +1 過，還不是季租成員
      const { useCase, memberIds, rosterIds } = setup({
        seasons: [seasonWith()],
        players: [player('P7'), player('P8', { displayName: 'WalkIn' })],
        sessions: [sessionWith('2026-W48', ['P8', 'P7'])],
      });

      const result = await useCase.execute(
        input([lineUser('L-P8', 'Whatever')]),
      );

      expect(result).toEqual({
        status: 'added',
        added: ['WalkIn'],
        alreadyMembers: [],
      });
      expect(await memberIds()).toEqual(['P8']);
      // 沒有重複，也沒有被移到最後
      expect(await rosterIds()).toEqual(['P8', 'P7']);
    });

    it('does not register already-members into the session', async () => {
      // P8 是季租成員但這週 -1 了，再被 /add 一次不該被加回名單
      const { useCase, rosterIds } = setup({
        seasons: [seasonWith({ memberIds: [p('P8')] })],
        players: [player('P7'), player('P8')],
        sessions: [sessionWith('2026-W48', ['P7'])],
      });

      await useCase.execute(input([lineUser('L-P8', 'Whatever')]));

      expect(await rosterIds()).toEqual(['P7']);
    });

    it('does not touch the session in a paused week', async () => {
      // 場次在暫停前就開了，報名資料保留但不再使用
      const { useCase, sessionRepository, memberIds, rosterIds } = setup({
        seasons: [seasonWith({ pausedWeeks: [w('2026-W48')] })],
        players: [player('P7')],
        sessions: [sessionWith('2026-W48', ['P7'])],
      });
      const save = vi.spyOn(sessionRepository, 'save');

      const result = await useCase.execute(input([lineUser('L1', 'Alice')]));

      expect(result).toEqual({
        status: 'added',
        added: ['Alice'],
        alreadyMembers: [],
      });
      expect(await memberIds()).toEqual(['P1']);
      expect(await rosterIds()).toEqual(['P7']);
      expect(save).not.toHaveBeenCalled();
    });

    it('does not register into the session before the first week', async () => {
      // 季從 W49 開始，W48 的場次是有人 +1 開的
      const { useCase, sessionRepository, memberIds, rosterIds } = setup({
        seasons: [seasonWith({ firstWeek: w('2026-W49') })],
        players: [player('P7')],
        sessions: [sessionWith('2026-W48', ['P7'])],
      });
      const save = vi.spyOn(sessionRepository, 'save');

      await useCase.execute(input([lineUser('L1', 'Alice')]));

      expect(await memberIds()).toEqual(['P1']);
      expect(await rosterIds()).toEqual(['P7']);
      expect(save).not.toHaveBeenCalled();
    });

    it('uses next week session from Thursday in Taipei', async () => {
      const { useCase, rosterIds } = setup({
        seasons: [seasonWith()],
        players: [player('P7')],
        sessions: [
          sessionWith('2026-W48', ['P7']),
          sessionWith('2026-W49', ['P7']),
        ],
      });

      await useCase.execute(input([lineUser('L1', 'Alice')], THURSDAY));

      expect(await rosterIds('2026-W48')).toEqual(['P7']);
      expect(await rosterIds('2026-W49')).toEqual(['P7', 'P1']);
    });
  });
});

import { UseCase } from '../../../../shared/application/index.js';
import { GetSeasonDetailInput } from './get-season-detail.input.js';
import { GetSeasonDetailResult } from './get-season-detail.result.js';
import { InMemorySeasonRepository } from '../../infrastructure/in-memory-season.repository.js';
import { InMemoryPlayerRepository } from '../../infrastructure/in-memory-player.repository.js';
import { Season } from '../../domain/season.js';
import { SeasonId } from '../../domain/season-id.js';
import { Player } from '../../domain/player.js';
import { PlayerId } from '../../domain/player-id.js';
import { WeekOf } from '../../domain/week-of.js';
import { SeasonRepository } from '../../domain/ports/season.repository.js';
import { PLAY_SCHEDULE } from '../../domain/play-schedule.js';
import { PlayerRepository } from '../../domain/ports/player.repository.js';

class GetSeasonDetailUseCase implements UseCase<
  GetSeasonDetailInput,
  Promise<GetSeasonDetailResult>
> {
  constructor(
    private readonly seasonRepository: SeasonRepository,
    private readonly playerRepository: PlayerRepository,
  ) {}

  async execute(input: GetSeasonDetailInput): Promise<GetSeasonDetailResult> {
    const week = PLAY_SCHEDULE.sessionWeekFor(input.now);

    const season = await this.seasonRepository.findCurrent(input.groupId, week);

    if (!season) {
      return { status: 'no-season' };
    }

    return this.toResult(season, week);
  }

  private async toResult(
    season: Season,
    currentWeek: WeekOf,
  ): Promise<GetSeasonDetailResult> {
    const players = await this.requireMembersAreAllPlayers(season.memberIds);

    const nameOf = (players: Player[], memberId: PlayerId) =>
      players.find((player) => player.id.equals(memberId))!.displayName;

    return {
      status: 'found',
      startDate: this.formatDateOfPlaySchedule(season.firstWeek),
      lastDate: this.formatDateOfPlaySchedule(season.lastWeek),
      pausedWeeks: season.pausedWeeks.map((week) =>
        this.formatDateOfPlaySchedule(week),
      ),
      remainCount: season.remainCount(currentWeek),
      members: season.memberIds.map((memberId) => nameOf(players, memberId)),
    };
  }

  private formatDateOfPlaySchedule(week: WeekOf): string {
    return PLAY_SCHEDULE.playDateOf(week);
  }

  private async requireMembersAreAllPlayers(
    memberIds: PlayerId[],
  ): Promise<Player[]> {
    const players = await this.playerRepository.findAllByIds(memberIds);
    if (
      memberIds.some(
        (memberId) => !players.some((player) => player.id.equals(memberId)),
      )
    ) {
      throw new Error('Some members are not players');
    }

    return players;
  }
}

const NOW = new Date('2026-11-25T04:00:00Z'); // 台北週三 12:00，2026-W48
const THURSDAY = new Date('2026-11-25T16:00:00Z'); // UTC 仍是週三，台北已是週四 00:00，目前場次是 2026-W49
const NEXT_WEDNESDAY = new Date('2026-12-02T04:00:00Z'); // 台北週三 12:00，2026-W49
const LAST_WEDNESDAY = new Date('2026-12-09T04:00:00Z'); // 台北週三 12:00，2026-W50（預設季的最後一場）
const AFTER_LAST = new Date('2026-12-09T16:00:00Z'); // 台北週四 00:00，目前場次是 2026-W51

const w = (week: string) => WeekOf.parse(week);
const p = (id: string) => PlayerId.of(id);

const input = (now: Date = NOW, groupId = 'G1') =>
  GetSeasonDetailInput.of(groupId, now);

/** 預設是 2026-W48 起 3 次的季（11/25、12/2、12/9），沒有成員、沒有暫停 */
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

const player = (id: string, displayName: string): Player =>
  Player.restore({
    id: p(id),
    groupId: 'G1',
    displayName,
    lineUserId: `L-${id}`,
  });

describe('GetSeasonDetailUseCase', () => {
  let seasons: InMemorySeasonRepository;
  let players: InMemoryPlayerRepository;
  let useCase: GetSeasonDetailUseCase;

  const setUp = (
    given: { seasons?: Season[]; players?: Player[] } = {},
  ): void => {
    seasons = InMemorySeasonRepository.with(...(given.seasons ?? []));
    players = InMemoryPlayerRepository.with(...(given.players ?? []));
    useCase = new GetSeasonDetailUseCase(seasons, players);
  };

  describe('no season', () => {
    it('reports no-season when the group has no season', async () => {
      setUp();

      await expect(useCase.execute(input())).resolves.toStrictEqual({
        status: 'no-season',
      });
    });

    it('does not use the season of another group', async () => {
      setUp({ seasons: [seasonWith({ groupId: 'G2' })] });

      await expect(useCase.execute(input())).resolves.toStrictEqual({
        status: 'no-season',
      });
    });

    it('reports no-season once the last play day has passed', async () => {
      setUp({ seasons: [seasonWith()] });

      await expect(useCase.execute(input(AFTER_LAST))).resolves.toStrictEqual({
        status: 'no-season',
      });
    });
  });

  describe('the period', () => {
    it('returns the first and last play days of the season', async () => {
      setUp({ seasons: [seasonWith()] });

      await expect(useCase.execute(input())).resolves.toStrictEqual({
        status: 'found',
        startDate: '2026-11-25',
        lastDate: '2026-12-09',
        pausedWeeks: [],
        remainCount: 3,
        members: [],
      });
    });

    it('returns a season that has not started yet', async () => {
      setUp({ seasons: [seasonWith({ firstWeek: w('2026-W50') })] });

      await expect(useCase.execute(input())).resolves.toMatchObject({
        status: 'found',
        startDate: '2026-12-09',
        lastDate: '2026-12-23',
        remainCount: 3,
      });
    });

    it('still returns the season on its last play day', async () => {
      setUp({ seasons: [seasonWith()] });

      await expect(
        useCase.execute(input(LAST_WEDNESDAY)),
      ).resolves.toMatchObject({ status: 'found', remainCount: 1 });
    });
  });

  describe('remaining count', () => {
    it('counts the current session as not played yet', async () => {
      setUp({ seasons: [seasonWith()] });

      await expect(
        useCase.execute(input(NEXT_WEDNESDAY)),
      ).resolves.toMatchObject({ remainCount: 2 });
    });

    it('counts the play day as played from Thursday in Taipei', async () => {
      setUp({ seasons: [seasonWith()] });

      await expect(useCase.execute(input(THURSDAY))).resolves.toMatchObject({
        remainCount: 2,
      });
    });

    it('does not count a paused week as played', async () => {
      setUp({ seasons: [seasonWith({ pausedWeeks: [w('2026-W48')] })] });

      // W48 暫停，打球週是 W49、W50、W51；W49 那天還沒打
      await expect(
        useCase.execute(input(NEXT_WEDNESDAY)),
      ).resolves.toMatchObject({ remainCount: 3 });
    });
  });

  describe('paused weeks', () => {
    it('returns the paused play days and the postponed last play day', async () => {
      setUp({ seasons: [seasonWith({ pausedWeeks: [w('2026-W49')] })] });

      await expect(useCase.execute(input())).resolves.toMatchObject({
        pausedWeeks: ['2026-12-02'],
        lastDate: '2026-12-16',
      });
    });

    it('sorts the paused play days by date', async () => {
      // 依暫停的先後存，不是依日期
      setUp({
        seasons: [seasonWith({ pausedWeeks: [w('2026-W50'), w('2026-W48')] })],
      });

      await expect(useCase.execute(input())).resolves.toMatchObject({
        pausedWeeks: ['2026-11-25', '2026-12-09'],
        lastDate: '2026-12-23',
      });
    });

    it('keeps listing a paused week that has passed', async () => {
      setUp({ seasons: [seasonWith({ pausedWeeks: [w('2026-W48')] })] });

      await expect(
        useCase.execute(input(NEXT_WEDNESDAY)),
      ).resolves.toMatchObject({ pausedWeeks: ['2026-11-25'] });
    });
  });

  describe('members', () => {
    it('returns the names of the members in the order they joined', async () => {
      // repository 依存入順序回傳（P1 在前），結果要照 memberIds 的順序
      setUp({
        seasons: [seasonWith({ memberIds: [p('P2'), p('P3'), p('P1')] })],
        players: [
          player('P1', '小明'),
          player('P2', '阿華'),
          player('P3', '大雄'),
        ],
      });

      await expect(useCase.execute(input())).resolves.toMatchObject({
        members: ['阿華', '大雄', '小明'],
      });
    });

    it('returns an empty list when the season has no members', async () => {
      setUp({ seasons: [seasonWith()], players: [player('P1', '小明')] });

      await expect(useCase.execute(input())).resolves.toMatchObject({
        members: [],
      });
    });

    it('throws when a member has no player', async () => {
      setUp({
        seasons: [seasonWith({ memberIds: [p('P1'), p('P404')] })],
        players: [player('P1', '小明')],
      });

      await expect(useCase.execute(input())).rejects.toThrow();
    });
  });

  it('does not save the season', async () => {
    setUp({ seasons: [seasonWith({ pausedWeeks: [w('2026-W49')] })] });
    const save = vi.spyOn(seasons, 'save');

    await useCase.execute(input());

    expect(save).not.toHaveBeenCalled();
  });
});

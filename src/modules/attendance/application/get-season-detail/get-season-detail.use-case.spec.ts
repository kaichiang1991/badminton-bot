import { UseCase } from '../../../../shared/application/index.js';
import { GetSeasonDetailInput } from './get-season-detail.input.js';
import { GetSeasonDetailResult } from './get-season-detail.result.js';
import { InMemorySeasonRepository } from '../../infrastructure/in-memory-season.repository.js';
import { Season } from '../../domain/season.js';
import { SeasonId } from '../../domain/season-id.js';
import { WeekOf } from '../../domain/week-of.js';
import { SeasonRepository } from '../../domain/ports/season.repository.js';
import { PLAY_SCHEDULE } from '../../domain/play-schedule.js';

class GetSeasonDetailUseCase implements UseCase<
  GetSeasonDetailInput,
  Promise<GetSeasonDetailResult>
> {
  constructor(private readonly seasonRepository: SeasonRepository) {}

  async execute(input: GetSeasonDetailInput): Promise<GetSeasonDetailResult> {
    const week = PLAY_SCHEDULE.sessionWeekFor(input.now);

    const season = await this.seasonRepository.findCurrent(input.groupId, week);

    if (!season) {
      return { status: 'no-season' };
    }

    return this.toResult(season, week);
  }

  private toResult(season: Season, currentWeek: WeekOf): GetSeasonDetailResult {
    return {
      status: 'found',
      startDate: this.formatDateOfPlaySchedule(season.firstWeek),
      lastDate: this.formatDateOfPlaySchedule(season.lastWeek),
      pausedWeeks: season.pausedWeeks.map((week) =>
        this.formatDateOfPlaySchedule(week),
      ),
      remainCount: season.remainCount(currentWeek),
      members: season.memberIds.map(String),
    };
  }
  private formatDateOfPlaySchedule(week: WeekOf): string {
    return PLAY_SCHEDULE.playDateOf(week);
  }
}

const NOW = new Date('2026-11-25T04:00:00Z'); // 台北週三 12:00，2026-W48

const w = (week: string) => WeekOf.parse(week);

const input = (
  p: { groupId: string; now: Date } = { groupId: 'G1', now: NOW },
) => GetSeasonDetailInput.of(p.groupId, p.now);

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

describe('GetSeasonDetailUseCase', () => {
  let useCase: GetSeasonDetailUseCase;

  it('no season found in the group', async () => {
    useCase = new GetSeasonDetailUseCase(InMemorySeasonRepository.empty());
    const result = await useCase.execute(input());

    expect(result).toStrictEqual({
      status: 'no-season',
    });
  });

  it('no season found when another group has a season', async () => {
    useCase = new GetSeasonDetailUseCase(
      InMemorySeasonRepository.with(seasonWith({ groupId: 'G2' })),
    );
    const result = await useCase.execute(input());

    expect(result).toStrictEqual({
      status: 'no-season',
    });
  });

  it('returns found season when groupId is correct', async () => {
    useCase = new GetSeasonDetailUseCase(
      InMemorySeasonRepository.with(seasonWith()),
    );
    const result = await useCase.execute(input());

    expect(result).toStrictEqual({
      status: 'found',
      startDate: '2026-11-25',
      lastDate: '2026-12-09',
      pausedWeeks: [],
      remainCount: 3,
      members: [],
    });
  });
});

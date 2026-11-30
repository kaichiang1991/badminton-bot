import { UseCase } from '../../../../shared/application/index.js';
import { GetSeasonDetailInput } from './get-season-detail.input.js';
import { GetSeasonDetailResult } from './get-season-detail.result.js';
import { InMemorySeasonRepository } from '../../infrastructure/in-memory-season.repository.js';
import { Season } from '../../domain/season.js';
import { SeasonId } from '../../domain/season-id.js';
import { WeekOf } from '../../domain/week-of.js';

class GetSeasonDetailUseCase implements UseCase<
  GetSeasonDetailInput,
  GetSeasonDetailResult
> {
  constructor(private readonly seasonRepository) {}

  execute(input: GetSeasonDetailInput): GetSeasonDetailResult {
    return { status: 'no-season' };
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

  it('no season found in the group', () => {
    useCase = new GetSeasonDetailUseCase(InMemorySeasonRepository.empty());
    const result = useCase.execute(input());

    expect(result).toStrictEqual({
      status: 'no-season',
    });
  });

  it('no season found when another group has a season', () => {
    useCase = new GetSeasonDetailUseCase(
      InMemorySeasonRepository.with(seasonWith({ groupId: 'G2' })),
    );
    const result = useCase.execute(input());

    expect(result).toStrictEqual({
      status: 'no-season',
    });
  });

  it('returns found season when groupId is correct', () => {
    useCase = new GetSeasonDetailUseCase(
      InMemorySeasonRepository.with(seasonWith()),
    );
    const result = useCase.execute(input());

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

import { UseCase } from '../../../../shared/application/index.js';
import { OpenSeasonInput } from './open-season.input.js';
import { OpenSeasonResult } from './open-season.result.js';
import { InMemorySeasonRepository } from '../../infrastructure/in-memory-season.repository.js';
import { SeasonRepository } from '../../domain/ports/season.repository.js';
import { WeekOf } from '../../domain/week-of.js';

class OpenSeasonUseCase implements UseCase<OpenSeasonInput, OpenSeasonResult> {
  constructor(private readonly seasonRepository: SeasonRepository) {}

  execute(input: OpenSeasonInput): OpenSeasonResult {
    throw new Error('Method not implemented.');
  }
}

const w = (week: string) => WeekOf.parse(week);
const input = () => OpenSeasonInput.of('G1', '2026-11-25', 10);

describe('OpenSeasonUseCase', () => {
  let useCase: OpenSeasonUseCase;

  it('opens a season and saves it', async () => {
    const seasonRepository = InMemorySeasonRepository.empty();
    const save = vi.spyOn(seasonRepository, 'save');
    useCase = new OpenSeasonUseCase(seasonRepository);

    await useCase.execute(input());

    expect(save).toHaveBeenCalled();
    expect(
      await seasonRepository.findCurrent('G1', w('2026-W48')),
    ).not.toBeNull();
  });
});

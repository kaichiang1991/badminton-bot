import { UseCase } from '../../../../shared/application/index.js';
import { OpenSeasonInput } from './open-season.input.js';
import { OpenSeasonResult } from './open-season.result.js';
import { InMemorySeasonRepository } from '../../infrastructure/in-memory-season.repository.js';
import { SeasonRepository } from '../../domain/ports/season.repository.js';
import { WeekOf } from '../../domain/week-of.js';
import { Season } from '../../domain/season.js';
import { SeasonId } from '../../domain/season-id.js';
import { PLAY_SCHEDULE } from '../../domain/play-schedule.js';
import { SeasonIdGenerator } from '../ports/season-id-generator.js';
import { startOfTaipeiDay } from '../../domain/taipei-time.js';

class OpenSeasonUseCase implements UseCase<
  OpenSeasonInput,
  Promise<OpenSeasonResult>
> {
  constructor(
    private readonly seasonRepository: SeasonRepository,
    private readonly seasonIdGenerator: SeasonIdGenerator,
  ) {}

  async execute(input: OpenSeasonInput): Promise<OpenSeasonResult> {
    const firstWeek = PLAY_SCHEDULE.sessionWeekFor(
      startOfTaipeiDay(input.startDate),
    );

    const currentWeek = PLAY_SCHEDULE.sessionWeekFor(input.now);
    const existing = await this.seasonRepository.findCurrent(
      input.groupId,
      currentWeek,
    );
    if (existing) {
      return { status: 'season-exists' };
    }

    const seasonId = this.seasonIdGenerator.next();
    const season = Season.open({
      id: seasonId,
      groupId: input.groupId,
      firstWeek,
      count: input.count,
      now: input.now,
    });

    await this.seasonRepository.save(season);

    return {
      status: 'opened',
      firstDate: PLAY_SCHEDULE.playDateOf(firstWeek),
      count: input.count,
    };
  }
}

class FixedSeasonIdGenerator extends SeasonIdGenerator {
  private seq = 0;
  next() {
    return SeasonId.of(`S${++this.seq}`);
  }
}

const NOW = new Date('2026-11-25T04:00:00Z');
const w = (week: string) => WeekOf.parse(week);
const input = (
  overrides: Partial<Parameters<typeof OpenSeasonInput.of>[0]> = {},
) =>
  OpenSeasonInput.of({
    groupId: 'G1',
    startDate: '2026-11-25',
    count: 10,
    now: NOW,
    ...overrides,
  });

describe('OpenSeasonUseCase', () => {
  let useCase: OpenSeasonUseCase;

  it('opens a season and saves it', async () => {
    const seasonRepository = InMemorySeasonRepository.empty();
    const save = vi.spyOn(seasonRepository, 'save');
    useCase = new OpenSeasonUseCase(
      seasonRepository,
      new FixedSeasonIdGenerator(),
    );

    await useCase.execute(input());

    expect(save).toHaveBeenCalled();
    expect(
      await seasonRepository.findCurrent('G1', w('2026-W48')),
    ).not.toBeNull();
  });

  it("uses the start date's week when it is a play day", async () => {
    useCase = new OpenSeasonUseCase(
      InMemorySeasonRepository.empty(),
      new FixedSeasonIdGenerator(),
    );

    const result = await useCase.execute(input({ startDate: '2026-11-25' }));

    expect(result).toMatchObject({
      status: 'opened',
      firstDate: '2026-11-25',
    });
  });

  it("uses the next play day when the start date is after this week's play day", async () => {
    useCase = new OpenSeasonUseCase(
      InMemorySeasonRepository.empty(),
      new FixedSeasonIdGenerator(),
    );

    const result = await useCase.execute(input({ startDate: '2026-11-26' }));

    expect(result).toMatchObject({
      status: 'opened',
      firstDate: '2026-12-02',
    });
  });

  it("uses the same week's play day when the start date is before it", async () => {
    useCase = new OpenSeasonUseCase(
      InMemorySeasonRepository.empty(),
      new FixedSeasonIdGenerator(),
    );

    const result = await useCase.execute(input({ startDate: '2026-11-30' }));

    expect(result).toMatchObject({
      status: 'opened',
      firstDate: '2026-12-02',
    });
  });

  it('uses the id from the generator', async () => {
    const idGenerator = new FixedSeasonIdGenerator();
    const seasonRepository = InMemorySeasonRepository.empty();
    useCase = new OpenSeasonUseCase(seasonRepository, idGenerator);

    await useCase.execute(input());
    const season = await seasonRepository.findCurrent('G1', w('2026-W48'));
    expect(season?.id.equals(SeasonId.of('S1'))).toBe(true);
  });

  describe('Already has one season', () => {
    const seasonWith = (
      overrides: Partial<Parameters<typeof Season.restore>[0]> = {},
    ): Season =>
      Season.restore({
        id: SeasonId.of('S1'),
        groupId: 'G1',
        firstWeek: WeekOf.parse('2026-W48'),
        count: 3,
        memberIds: [],
        pausedWeeks: [],
        ...overrides,
      });

    it('rejects when a season is in progress', async () => {
      const seasonRepository = InMemorySeasonRepository.with(seasonWith());
      const save = vi.spyOn(seasonRepository, 'save');
      useCase = new OpenSeasonUseCase(
        seasonRepository,
        new FixedSeasonIdGenerator(),
      );

      const result = await useCase.execute(input());

      expect(result).toMatchObject({ status: 'season-exists' });
      expect(save).not.toHaveBeenCalled();
    });
  });
});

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

    it("rejects when the existing season hasn't started yet", async () => {
      const seasonRepository = InMemorySeasonRepository.with(
        seasonWith({ firstWeek: w('2026-W50') }),
      );
      const save = vi.spyOn(seasonRepository, 'save');
      useCase = new OpenSeasonUseCase(
        seasonRepository,
        new FixedSeasonIdGenerator(),
      );

      const result = await useCase.execute(input());

      expect(result).toEqual({ status: 'season-exists' });
      expect(save).not.toHaveBeenCalled();
    });

    it('opens a new season after the previous one has finished', async () => {
      // W40、W41 兩場都早於目前的 W48
      useCase = new OpenSeasonUseCase(
        InMemorySeasonRepository.with(
          seasonWith({ firstWeek: w('2026-W40'), count: 2 }),
        ),
        new FixedSeasonIdGenerator(),
      );

      const result = await useCase.execute(input());

      expect(result).toEqual({
        status: 'opened',
        firstDate: '2026-11-25',
        count: 10,
      });
    });

    it('ignores seasons of other groups', async () => {
      const seasonRepository = InMemorySeasonRepository.with(
        seasonWith({ groupId: 'G2' }),
      );
      useCase = new OpenSeasonUseCase(
        seasonRepository,
        new FixedSeasonIdGenerator(),
      );

      const result = await useCase.execute(input());

      expect(result).toMatchObject({ status: 'opened' });
      expect(
        (await seasonRepository.findCurrent('G1', w('2026-W48')))?.groupId,
      ).toBe('G1');
    });
  });

  // 已決定不擋過去的起始日
  describe('Start date in the past', () => {
    it('opens a season whose start date is in the past', async () => {
      const seasonRepository = InMemorySeasonRepository.empty();
      useCase = new OpenSeasonUseCase(
        seasonRepository,
        new FixedSeasonIdGenerator(),
      );

      // 2026-11-04 是三週前的週三（W45）
      const result = await useCase.execute(input({ startDate: '2026-11-04' }));

      expect(result).toEqual({
        status: 'opened',
        firstDate: '2026-11-04',
        count: 10,
      });
      const season = await seasonRepository.findCurrent('G1', w('2026-W48'));
      expect(season?.firstWeek.equals(w('2026-W45'))).toBe(true);
      // W45、W46、W47 已經過了
      expect(season?.playedCount(w('2026-W48'))).toBe(3);
    });

    it('opens a season that is already finished', async () => {
      const seasonRepository = InMemorySeasonRepository.empty();
      useCase = new OpenSeasonUseCase(
        seasonRepository,
        new FixedSeasonIdGenerator(),
      );

      // 兩場：2026-09-02、2026-09-09，都早於目前的 W48
      const result = await useCase.execute(
        input({ startDate: '2026-09-02', count: 2 }),
      );

      expect(result).toEqual({
        status: 'opened',
        firstDate: '2026-09-02',
        count: 2,
      });
      // 一開就不是目前這一季，所以可以馬上再開一季
      expect(
        await seasonRepository.findCurrent('G1', w('2026-W48')),
      ).toBeNull();
      await expect(useCase.execute(input())).resolves.toMatchObject({
        status: 'opened',
      });
    });
  });
});

import { Season } from '../../domain/season.js';
import { SeasonId } from '../../domain/season-id.js';
import { WeekOf } from '../../domain/week-of.js';
import { InMemorySeasonRepository } from '../../infrastructure/in-memory-season.repository.js';
import { PauseSessionInput } from './pause-session.input.js';
import { PauseSessionUseCase } from './pause-session.use-case.js';

const NOW = new Date('2026-11-25T04:00:00Z'); // 台北週三 12:00，2026-W48
const THURSDAY = new Date('2026-11-25T16:00:00Z'); // 台北週四 00:00，目前場次是 2026-W49

const w = (week: string) => WeekOf.parse(week);

/** 預設是 2026-W48 ～ W50 的季（打球日 11/25、12/2、12/9），NOW 是第一週 */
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

const current = (now: Date = NOW, groupId = 'G1') =>
  PauseSessionInput.current({ groupId, now });

const onDate = (date: string, now: Date = NOW, groupId = 'G1') =>
  PauseSessionInput.onDate({ groupId, date, now });

describe('PauseSessionUseCase', () => {
  let seasons: InMemorySeasonRepository;
  let useCase: PauseSessionUseCase;

  const setUp = (...existing: Season[]) => {
    seasons = InMemorySeasonRepository.with(...existing);
    useCase = new PauseSessionUseCase(seasons);
  };

  /** 存起來的季（不是測試手上那個物件）暫停了哪些週 */
  const pausedWeeks = async () =>
    (await seasons.findCurrent('G1', w('2026-W48')))?.pausedWeeks.map(String);

  describe('without a date', () => {
    it('pauses the week of the current session', async () => {
      setUp(seasonWith());

      const result = await useCase.execute(current());

      expect(result).toMatchObject({
        status: 'paused',
        playDate: '2026-11-25',
      });
      expect(await pausedWeeks()).toEqual(['2026-W48']);
    });

    it('pauses next week once the play day has passed', async () => {
      setUp(seasonWith());

      const result = await useCase.execute(current(THURSDAY));

      expect(result).toMatchObject({
        status: 'paused',
        playDate: '2026-12-02',
      });
      expect(await pausedWeeks()).toEqual(['2026-W49']);
    });

    it('reports outside-season when the season has not started yet', async () => {
      setUp(seasonWith({ firstWeek: w('2026-W50') }));

      await expect(useCase.execute(current())).resolves.toEqual({
        status: 'outside-season',
        playDate: '2026-11-25',
      });
      expect(await pausedWeeks()).toEqual([]);
    });
  });

  describe('with a date', () => {
    it('pauses the week of that play day', async () => {
      setUp(seasonWith());

      const result = await useCase.execute(onDate('2026-12-09'));

      expect(result).toMatchObject({
        status: 'paused',
        playDate: '2026-12-09',
      });
      expect(await pausedWeeks()).toEqual(['2026-W50']);
    });

    it('can pause the current week by its date', async () => {
      setUp(seasonWith());

      const result = await useCase.execute(onDate('2026-11-25'));

      expect(result).toMatchObject({
        status: 'paused',
        playDate: '2026-11-25',
      });
    });

    it.each([
      ['the day before the play day', '2026-12-08'],
      ['the day after the play day', '2026-12-10'],
      ['a Sunday', '2026-12-06'],
    ])('reports not-a-play-day for %s', async (_, date) => {
      setUp(seasonWith());

      await expect(useCase.execute(onDate(date))).resolves.toEqual({
        status: 'not-a-play-day',
        date,
      });
      expect(await pausedWeeks()).toEqual([]);
    });

    it('reports outside-season for a play day after the last one', async () => {
      setUp(seasonWith());

      await expect(useCase.execute(onDate('2026-12-16'))).resolves.toEqual({
        status: 'outside-season',
        playDate: '2026-12-16',
      });
    });

    it('reports already-played for a play day before the current session', async () => {
      setUp(seasonWith());

      await expect(
        useCase.execute(onDate('2026-11-25', THURSDAY)),
      ).resolves.toEqual({ status: 'already-played', playDate: '2026-11-25' });
      expect(await pausedWeeks()).toEqual([]);
    });
  });

  describe('the last play day', () => {
    it('moves back one week when a week is paused', async () => {
      setUp(seasonWith());

      // 原本最後一場是 12/9（W50）
      await expect(useCase.execute(current())).resolves.toEqual({
        status: 'paused',
        playDate: '2026-11-25',
        lastDate: '2026-12-16',
      });
    });

    it('keeps moving back for every paused week', async () => {
      setUp(seasonWith({ pausedWeeks: [w('2026-W49')] }));

      // 已經暫停一週，最後一場是 12/16；再暫停一週延到 12/23
      await expect(useCase.execute(current())).resolves.toMatchObject({
        status: 'paused',
        lastDate: '2026-12-23',
      });
    });

    it('can pause the week the season was extended into', async () => {
      setUp(seasonWith({ pausedWeeks: [w('2026-W49')] }));

      await expect(useCase.execute(onDate('2026-12-16'))).resolves.toEqual({
        status: 'paused',
        playDate: '2026-12-16',
        lastDate: '2026-12-23',
      });
    });
  });

  describe('already paused', () => {
    it('reports already-paused and keeps the season unchanged', async () => {
      setUp(seasonWith({ pausedWeeks: [w('2026-W48')] }));

      await expect(useCase.execute(current())).resolves.toEqual({
        status: 'already-paused',
        playDate: '2026-11-25',
      });
      expect(await pausedWeeks()).toEqual(['2026-W48']);
    });

    it('reports already-paused for a paused date', async () => {
      setUp(seasonWith({ pausedWeeks: [w('2026-W49')] }));

      await expect(useCase.execute(onDate('2026-12-02'))).resolves.toEqual({
        status: 'already-paused',
        playDate: '2026-12-02',
      });
    });
  });

  describe('no season', () => {
    it('reports no-season when the group has no season', async () => {
      setUp();

      await expect(useCase.execute(current())).resolves.toEqual({
        status: 'no-season',
      });
    });

    it('reports no-season when the season is over', async () => {
      setUp(seasonWith());

      await expect(
        useCase.execute(current(new Date('2026-12-16T04:00:00Z'))),
      ).resolves.toEqual({ status: 'no-season' });
    });

    it('does not use the season of another group', async () => {
      setUp(seasonWith());

      await expect(useCase.execute(current(NOW, 'G2'))).resolves.toEqual({
        status: 'no-season',
      });
      expect(await pausedWeeks()).toEqual([]);
    });

    it('reports no-season before checking the date', async () => {
      setUp();

      await expect(useCase.execute(onDate('2026-12-08'))).resolves.toEqual({
        status: 'no-season',
      });
    });
  });

  describe('saving', () => {
    it('saves the season when paused', async () => {
      setUp(seasonWith());
      const save = vi.spyOn(seasons, 'save');

      await useCase.execute(current());

      expect(save).toHaveBeenCalledOnce();
    });

    it('does not save when nothing changed', async () => {
      setUp(seasonWith({ pausedWeeks: [w('2026-W48')] }));
      const save = vi.spyOn(seasons, 'save');

      await useCase.execute(current());
      await useCase.execute(onDate('2026-12-08'));

      expect(save).not.toHaveBeenCalled();
    });
  });

  it('rethrows errors that are not CannotPauseError', async () => {
    const season = seasonWith();
    setUp(season);
    vi.spyOn(season, 'pause').mockImplementation(() => {
      throw new Error('boom');
    });

    await expect(useCase.execute(current())).rejects.toThrow('boom');
  });
});

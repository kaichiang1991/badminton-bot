import { Season } from '../../domain/season.js';
import { SeasonId } from '../../domain/season-id.js';
import { WeekOf } from '../../domain/week-of.js';
import { InMemorySeasonRepository } from '../../infrastructure/in-memory-season.repository.js';
import { ResumeSessionInput } from './resume-session.input.js';
import { ResumeSessionUseCase } from './resume-session.use-case.js';

const NOW = new Date('2026-11-25T04:00:00Z'); // 台北週三 12:00，2026-W48
const THURSDAY = new Date('2026-11-25T16:00:00Z'); // 台北週四 00:00，目前場次是 2026-W49

const w = (week: string) => WeekOf.parse(week);

/**
 * 預設是 2026-W48 起 3 次的季，W48（11/25）已暫停：
 * 打球日是 12/2、12/9、12/16，NOW 是暫停的那一週。
 */
const seasonWith = (
  overrides: Partial<Parameters<typeof Season.restore>[0]> = {},
): Season =>
  Season.restore({
    id: SeasonId.of('S1'),
    groupId: 'G1',
    firstWeek: w('2026-W48'),
    count: 3,
    memberIds: [],
    pausedWeeks: [w('2026-W48')],
    ...overrides,
  });

const current = (now: Date = NOW, groupId = 'G1') =>
  ResumeSessionInput.current({ groupId, now });

const onDate = (date: string, now: Date = NOW, groupId = 'G1') =>
  ResumeSessionInput.onDate({ groupId, date, now });

describe('ResumeSessionUseCase', () => {
  let seasons: InMemorySeasonRepository;
  let useCase: ResumeSessionUseCase;

  const setUp = (...existing: Season[]) => {
    seasons = InMemorySeasonRepository.with(...existing);
    useCase = new ResumeSessionUseCase(seasons);
  };

  /** 存起來的季（不是測試手上那個物件）暫停了哪些週 */
  const pausedWeeks = async () =>
    (await seasons.findCurrent('G1', w('2026-W48')))?.pausedWeeks.map(String);

  describe('without a date', () => {
    it('resumes the week of the current session', async () => {
      setUp(seasonWith());

      const result = await useCase.execute(current());

      expect(result).toMatchObject({
        status: 'resumed',
        playDate: '2026-11-25',
      });
      expect(await pausedWeeks()).toEqual([]);
    });

    it('resumes next week once the play day has passed', async () => {
      setUp(seasonWith({ pausedWeeks: [w('2026-W49')] }));

      const result = await useCase.execute(current(THURSDAY));

      expect(result).toMatchObject({
        status: 'resumed',
        playDate: '2026-12-02',
      });
      expect(await pausedWeeks()).toEqual([]);
    });

    it('reports not-paused when the current week is not paused', async () => {
      setUp(seasonWith({ pausedWeeks: [w('2026-W49')] }));

      await expect(useCase.execute(current())).resolves.toEqual({
        status: 'not-paused',
        playDate: '2026-11-25',
      });
      expect(await pausedWeeks()).toEqual(['2026-W49']);
    });
  });

  describe('with a date', () => {
    it('resumes the week of that play day', async () => {
      setUp(seasonWith({ pausedWeeks: [w('2026-W48'), w('2026-W50')] }));

      const result = await useCase.execute(onDate('2026-12-09'));

      expect(result).toMatchObject({
        status: 'resumed',
        playDate: '2026-12-09',
      });
      // 只恢復指定的那一週
      expect(await pausedWeeks()).toEqual(['2026-W48']);
    });

    it.each([
      ['the day before the play day', '2026-11-24'],
      ['the day after the play day', '2026-11-26'],
      ['a Sunday', '2026-11-29'],
    ])('reports not-a-play-day for %s', async (_, date) => {
      setUp(seasonWith());

      await expect(useCase.execute(onDate(date))).resolves.toEqual({
        status: 'not-a-play-day',
        date,
      });
      expect(await pausedWeeks()).toEqual(['2026-W48']);
    });

    it('reports not-paused for a play day that is not paused', async () => {
      setUp(seasonWith());

      await expect(useCase.execute(onDate('2026-12-02'))).resolves.toEqual({
        status: 'not-paused',
        playDate: '2026-12-02',
      });
    });

    it('reports not-paused for a play day outside the season', async () => {
      setUp(seasonWith());

      await expect(useCase.execute(onDate('2027-06-02'))).resolves.toEqual({
        status: 'not-paused',
        playDate: '2027-06-02',
      });
    });

    it('reports already-played for a paused week before the current session', async () => {
      setUp(seasonWith());

      await expect(
        useCase.execute(onDate('2026-11-25', THURSDAY)),
      ).resolves.toEqual({ status: 'already-played', playDate: '2026-11-25' });
      expect(await pausedWeeks()).toEqual(['2026-W48']);
    });
  });

  describe('the last play day', () => {
    it('moves forward one week when a week is resumed', async () => {
      setUp(seasonWith());

      // 暫停一週時最後一場是 12/16（W51），恢復後回到 12/9（W50）
      await expect(useCase.execute(current())).resolves.toEqual({
        status: 'resumed',
        playDate: '2026-11-25',
        lastDate: '2026-12-09',
      });
    });

    it('still counts the other paused weeks', async () => {
      setUp(seasonWith({ pausedWeeks: [w('2026-W48'), w('2026-W49')] }));

      // 暫停兩週時最後一場是 12/23；恢復一週後是 12/16
      await expect(useCase.execute(current())).resolves.toMatchObject({
        status: 'resumed',
        lastDate: '2026-12-16',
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
        useCase.execute(current(new Date('2026-12-23T04:00:00Z'))),
      ).resolves.toEqual({ status: 'no-season' });
    });

    it('does not use the season of another group', async () => {
      setUp(seasonWith());

      await expect(useCase.execute(current(NOW, 'G2'))).resolves.toEqual({
        status: 'no-season',
      });
      expect(await pausedWeeks()).toEqual(['2026-W48']);
    });

    it('reports no-season before checking the date', async () => {
      setUp();

      await expect(useCase.execute(onDate('2026-11-24'))).resolves.toEqual({
        status: 'no-season',
      });
    });
  });

  describe('saving', () => {
    it('saves the season when resumed', async () => {
      setUp(seasonWith());
      const save = vi.spyOn(seasons, 'save');

      await useCase.execute(current());

      expect(save).toHaveBeenCalledOnce();
    });

    it('does not save when nothing changed', async () => {
      setUp(seasonWith());
      const save = vi.spyOn(seasons, 'save');

      await useCase.execute(onDate('2026-12-02'));
      await useCase.execute(onDate('2026-11-24'));

      expect(save).not.toHaveBeenCalled();
    });
  });

  it('rethrows errors that are not CannotResumeError', async () => {
    const season = seasonWith();
    setUp(season);
    vi.spyOn(season, 'resume').mockImplementation(() => {
      throw new Error('boom');
    });

    await expect(useCase.execute(current())).rejects.toThrow('boom');
  });
});

import { PlayerId } from '../domain/player-id.js';
import { Season } from '../domain/season.js';
import { SeasonId } from '../domain/season-id.js';
import { WeekOf } from '../domain/week-of.js';
import { InMemorySeasonRepository } from './in-memory-season.repository.js';

const w = (value: string) => WeekOf.parse(value);

/** 預設 W48 開始、3 次 → 最後一場 W50 */
const season = (
  s: {
    id?: string;
    groupId?: string;
    members?: string[];
    paused?: string[];
  } = {},
) =>
  Season.restore({
    id: SeasonId.of(s.id ?? 'S1'),
    groupId: s.groupId ?? 'G1',
    firstWeek: w('2026-W48'),
    count: 3,
    memberIds: (s.members ?? []).map((id) => PlayerId.of(id)),
    pausedWeeks: (s.paused ?? []).map((week) => w(week)),
  });

describe('InMemorySeasonRepository', () => {
  describe('findCurrent', () => {
    it('returns null when the repository is empty', async () => {
      const repository = InMemorySeasonRepository.empty();

      expect(await repository.findCurrent('G1', w('2026-W48'))).toBeNull();
    });

    it('returns null for a season of another group', async () => {
      const repository = InMemorySeasonRepository.with(season({ groupId: 'G2' }));

      expect(await repository.findCurrent('G1', w('2026-W48'))).toBeNull();
    });

    it.each(['2026-W47', '2026-W48', '2026-W49', '2026-W50'])(
      'finds the season when the current week is %s (before start, in season, last week)',
      async (currentWeek) => {
        const current = season();
        const repository = InMemorySeasonRepository.with(current);

        expect(await repository.findCurrent('G1', w(currentWeek))).toBe(current);
      },
    );

    it('returns null after the last week', async () => {
      const repository = InMemorySeasonRepository.with(season());

      expect(await repository.findCurrent('G1', w('2026-W51'))).toBeNull();
    });

    it('uses the derived lastWeek, so a pause keeps the season current longer', async () => {
      // W49 暫停 → 最後一場延到 W51
      const paused = season({ paused: ['2026-W49'] });
      const repository = InMemorySeasonRepository.with(paused);

      expect(await repository.findCurrent('G1', w('2026-W51'))).toBe(paused);
    });

    it('skips an ended season and finds the current one in the same group', async () => {
      const ended = Season.restore({
        id: SeasonId.of('S0'),
        groupId: 'G1',
        firstWeek: w('2026-W40'),
        count: 3,
        memberIds: [],
        pausedWeeks: [],
      });
      const current = season({ id: 'S1' });
      const repository = InMemorySeasonRepository.with(ended, current);

      expect(await repository.findCurrent('G1', w('2026-W48'))).toBe(current);
    });
  });

  describe('save', () => {
    it('stores a new season', async () => {
      const repository = InMemorySeasonRepository.empty();
      const saved = season();

      await repository.save(saved);

      expect(await repository.findCurrent('G1', w('2026-W48'))).toBe(saved);
    });

    it('replaces the season with the same id', async () => {
      const repository = InMemorySeasonRepository.with(season({ members: [] }));
      const updated = season({ members: ['P1'] });

      await repository.save(updated);

      const found = await repository.findCurrent('G1', w('2026-W48'));
      expect(found).toBe(updated);
      expect(found?.memberIds.map(String)).toEqual(['P1']);
    });
  });
});

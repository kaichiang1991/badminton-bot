import { OpenSeasonUseCase } from '../../attendance/application/open-season/open-season.use-case.js';
import { SeasonIdGenerator } from '../../attendance/application/ports/season-id-generator.js';
import { SeasonId } from '../../attendance/domain/season-id.js';
import { InMemorySeasonRepository } from '../../attendance/infrastructure/in-memory-season.repository.js';
import { SeasonManagerAdapter } from './season-manager.adapter.js';

const NOW = new Date('2026-11-25T04:00:00Z'); // 台北週三 12:00

class FixedSeasonIdGenerator extends SeasonIdGenerator {
  private seq = 0;
  next() {
    return SeasonId.of(`S${++this.seq}`);
  }
}

/**
 * 用真的 attendance use case + in-memory repository，
 * 驗證 adapter 把 line 的參數正確轉成 attendance 的 input，結果也正確帶回來。
 */
describe('SeasonManagerAdapter', () => {
  let adapter: SeasonManagerAdapter;

  beforeEach(() => {
    adapter = new SeasonManagerAdapter(
      new OpenSeasonUseCase(
        InMemorySeasonRepository.empty(),
        new FixedSeasonIdGenerator(),
      ),
    );
  });

  const open = (
    overrides: Partial<Parameters<SeasonManagerAdapter['openSeason']>[0]> = {},
  ) =>
    adapter.openSeason({
      groupId: 'C123',
      startDate: '2026-12-02',
      count: 12,
      now: NOW,
      ...overrides,
    });

  describe('openSeason', () => {
    it('opens a season and returns the outcome', async () => {
      await expect(open()).resolves.toEqual({
        status: 'opened',
        firstDate: '2026-12-02',
        count: 12,
      });
    });

    it('passes the start date through', async () => {
      // 2026-12-03 是週四，第一場往後移到下週三
      await expect(open({ startDate: '2026-12-03' })).resolves.toEqual({
        status: 'opened',
        firstDate: '2026-12-09',
        count: 12,
      });
    });

    it('reports season-exists when the group already has a season', async () => {
      await open();

      await expect(open()).resolves.toEqual({ status: 'season-exists' });
    });

    it('keeps seasons of different groups apart', async () => {
      await open();

      await expect(open({ groupId: 'C999' })).resolves.toMatchObject({
        status: 'opened',
      });
    });
  });
});

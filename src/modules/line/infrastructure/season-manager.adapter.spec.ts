import { AddSeasonMembersUseCase } from '../../attendance/application/add-season-members/add-season-members.use-case.js';
import { PauseSessionUseCase } from '../../attendance/application/pause-session/pause-session.use-case.js';
import { ResumeSessionUseCase } from '../../attendance/application/resume-session/resume-session.use-case.js';
import { OpenSeasonUseCase } from '../../attendance/application/open-season/open-season.use-case.js';
import { GetSeasonDetailUseCase } from '../../attendance/application/get-season-detail/get-season-detail.use-case.js';
import { PlayerIdGenerator } from '../../attendance/application/ports/player-id-generator.js';
import { SeasonIdGenerator } from '../../attendance/application/ports/season-id-generator.js';
import { PlayerId } from '../../attendance/domain/player-id.js';
import { SeasonId } from '../../attendance/domain/season-id.js';
import { InMemoryPlayerRepository } from '../../attendance/infrastructure/in-memory-player.repository.js';
import { InMemorySeasonRepository } from '../../attendance/infrastructure/in-memory-season.repository.js';
import { InMemorySessionRepository } from '../../attendance/infrastructure/in-memory-session.repository.js';
import { SeasonManagerAdapter } from './season-manager.adapter.js';

const NOW = new Date('2026-11-25T04:00:00Z'); // 台北週三 12:00

class FixedSeasonIdGenerator extends SeasonIdGenerator {
  private seq = 0;
  next() {
    return SeasonId.of(`S${++this.seq}`);
  }
}

class FixedPlayerIdGenerator extends PlayerIdGenerator {
  private seq = 0;
  next() {
    return PlayerId.of(`P${++this.seq}`);
  }
}

/**
 * 用真的 attendance use case + in-memory repository，
 * 驗證 adapter 把 line 的參數正確轉成 attendance 的 input，結果也正確帶回來。
 */
describe('SeasonManagerAdapter', () => {
  let adapter: SeasonManagerAdapter;

  beforeEach(() => {
    // 所有 use case 共用同一個 season repository，`/add`、`/pause`、`/resume`、`/detail` 才看得到 `/season` 開的季
    // player repository 也共用，`/detail` 才查得到 `/add` 建立的球員名字
    const seasons = InMemorySeasonRepository.empty();
    const players = InMemoryPlayerRepository.empty();
    adapter = new SeasonManagerAdapter(
      new OpenSeasonUseCase(seasons, new FixedSeasonIdGenerator()),
      new AddSeasonMembersUseCase(
        seasons,
        players,
        InMemorySessionRepository.empty(),
        new FixedPlayerIdGenerator(),
      ),
      new PauseSessionUseCase(seasons),
      new ResumeSessionUseCase(seasons),
      new GetSeasonDetailUseCase(seasons, players),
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

  describe('addMembers', () => {
    // 季從 2026-12-02 開始；用季開始之後的時間，`/add` 才找得到目前這一季
    const IN_SEASON = new Date('2026-12-02T04:00:00Z');
    const KAI = { lineUserId: 'U1', displayName: 'Kai' };
    const AMY = { lineUserId: 'U2', displayName: 'Amy' };

    const add = (
      members: { lineUserId: string; displayName: string }[],
      overrides: Partial<
        Parameters<SeasonManagerAdapter['addMembers']>[0]
      > = {},
    ) =>
      adapter.addMembers({
        groupId: 'C123',
        members,
        now: IN_SEASON,
        ...overrides,
      });

    it('reports no-season when the group has no season', async () => {
      await expect(add([KAI])).resolves.toEqual({ status: 'no-season' });
    });

    it('adds the members and returns their display names', async () => {
      await open();

      const outcome = await add([KAI, AMY]);

      expect(outcome).toMatchObject({ status: 'added', alreadyMembers: [] });
      // 同一次 /add 的人彼此不保證順序
      expect(outcome.status === 'added' && [...outcome.added].sort()).toEqual([
        'Amy',
        'Kai',
      ]);
    });

    it('reports members who were already in the season', async () => {
      await open();
      await add([KAI]);

      await expect(add([KAI, AMY])).resolves.toEqual({
        status: 'added',
        added: ['Amy'],
        alreadyMembers: ['Kai'],
      });
    });

    it('passes the group through', async () => {
      await open();

      await expect(add([KAI], { groupId: 'C999' })).resolves.toEqual({
        status: 'no-season',
      });
    });

    it('passes the time through', async () => {
      await open({ count: 1 });

      // 只有一場的季在 2026-12-02 打完，隔週已經沒有季
      await expect(
        add([KAI], { now: new Date('2026-12-09T04:00:00Z') }),
      ).resolves.toEqual({ status: 'no-season' });
    });
  });

  describe('pauseSession', () => {
    // 季從 2026-12-02 開始、共 12 週（最後一場 2027-02-17）；now 是第一場當天
    const IN_SEASON = new Date('2026-12-02T04:00:00Z');

    const pause = (
      date: string | null,
      overrides: Partial<
        Parameters<SeasonManagerAdapter['pauseSession']>[0]
      > = {},
    ) =>
      adapter.pauseSession({
        groupId: 'C123',
        date,
        now: IN_SEASON,
        ...overrides,
      });

    it('pauses the current session when the date is null', async () => {
      await open();

      await expect(pause(null)).resolves.toEqual({
        status: 'paused',
        playDate: '2026-12-02',
        lastDate: '2027-02-24',
      });
    });

    it('pauses the given date', async () => {
      await open();

      await expect(pause('2026-12-30')).resolves.toEqual({
        status: 'paused',
        playDate: '2026-12-30',
        lastDate: '2027-02-24',
      });
    });

    it('passes the date through', async () => {
      await open();

      // 2026-12-31 是週四
      await expect(pause('2026-12-31')).resolves.toEqual({
        status: 'not-a-play-day',
        date: '2026-12-31',
      });
    });

    it('reports the reason when the week cannot be paused', async () => {
      await open();
      await pause('2026-12-30');

      await expect(pause('2026-12-30')).resolves.toEqual({
        status: 'already-paused',
        playDate: '2026-12-30',
      });
    });

    it('passes the group through', async () => {
      await open();

      await expect(pause(null, { groupId: 'C999' })).resolves.toEqual({
        status: 'no-season',
      });
    });

    it('passes the time through', async () => {
      await open();

      // 一週後，第一場已經打過
      await expect(
        pause('2026-12-02', { now: new Date('2026-12-09T04:00:00Z') }),
      ).resolves.toEqual({ status: 'already-played', playDate: '2026-12-02' });
    });
  });

  describe('resumeSession', () => {
    // 季從 2026-12-02 開始、共 12 週（最後一場 2027-02-17）；now 是第一場當天
    const IN_SEASON = new Date('2026-12-02T04:00:00Z');

    const params = (
      date: string | null,
      overrides: Partial<
        Parameters<SeasonManagerAdapter['resumeSession']>[0]
      > = {},
    ) => ({ groupId: 'C123', date, now: IN_SEASON, ...overrides });

    const pause = (date: string | null) => adapter.pauseSession(params(date));
    const resume = (
      date: string | null,
      overrides: Parameters<typeof params>[1] = {},
    ) => adapter.resumeSession(params(date, overrides));

    it('resumes the current session when the date is null', async () => {
      await open();
      await pause(null);

      await expect(resume(null)).resolves.toEqual({
        status: 'resumed',
        playDate: '2026-12-02',
        lastDate: '2027-02-17',
      });
    });

    it('resumes the given date', async () => {
      await open();
      await pause('2026-12-30');

      await expect(resume('2026-12-30')).resolves.toEqual({
        status: 'resumed',
        playDate: '2026-12-30',
        lastDate: '2027-02-17',
      });
    });

    it('passes the date through', async () => {
      await open();

      // 2026-12-31 是週四
      await expect(resume('2026-12-31')).resolves.toEqual({
        status: 'not-a-play-day',
        date: '2026-12-31',
      });
    });

    it('reports not-paused when the week is not paused', async () => {
      await open();

      await expect(resume('2026-12-30')).resolves.toEqual({
        status: 'not-paused',
        playDate: '2026-12-30',
      });
    });

    it('passes the group through', async () => {
      await open();
      await pause(null);

      await expect(resume(null, { groupId: 'C999' })).resolves.toEqual({
        status: 'no-season',
      });
    });

    it('passes the time through', async () => {
      await open();
      await pause('2026-12-02');

      // 一週後，暫停的那週已經過了
      await expect(
        resume('2026-12-02', { now: new Date('2026-12-09T04:00:00Z') }),
      ).resolves.toEqual({ status: 'already-played', playDate: '2026-12-02' });
    });
  });

  describe('showSeasonDetail', () => {
    // 季從 2026-12-02 開始、共 12 週（最後一場 2027-02-17）；NOW 是季開始前一週
    const detail = (
      overrides: Partial<
        Parameters<SeasonManagerAdapter['showSeasonDetail']>[0]
      > = {},
    ) => adapter.showSeasonDetail({ groupId: 'C123', now: NOW, ...overrides });

    const addMember = (lineUserId: string, displayName: string) =>
      adapter.addMembers({
        groupId: 'C123',
        members: [{ lineUserId, displayName }],
        now: NOW,
      });

    it('returns the detail of the current season', async () => {
      await open();
      // 分兩次加：同一次 /add 的人彼此不保證順序
      await addMember('U-A', '阿華');
      await addMember('U-B', '小明');
      await adapter.pauseSession({
        groupId: 'C123',
        date: '2026-12-30',
        now: NOW,
      });

      await expect(detail()).resolves.toEqual({
        status: 'found',
        startDate: '2026-12-02',
        lastDate: '2027-02-24',
        pausedDates: ['2026-12-30'],
        remainingCount: 12,
        members: ['阿華', '小明'],
      });
    });

    it('reports no-season when the group has no season', async () => {
      await expect(detail()).resolves.toEqual({ status: 'no-season' });
    });

    it('passes the group through', async () => {
      await open();

      await expect(detail({ groupId: 'C999' })).resolves.toEqual({
        status: 'no-season',
      });
    });

    it('passes the time through', async () => {
      await open();

      // 第一場（12/2）的隔週，已經打了一場
      await expect(
        detail({ now: new Date('2026-12-09T04:00:00Z') }),
      ).resolves.toMatchObject({ status: 'found', remainingCount: 11 });
    });
  });
});

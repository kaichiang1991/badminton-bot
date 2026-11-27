import { CurrentSessionResolver } from './current-session-resolver.js';
import { InMemorySessionRepository } from '../infrastructure/in-memory-session.repository.js';
import { InMemorySeasonRepository } from '../infrastructure/in-memory-season.repository.js';
import { Season } from '../domain/season.js';
import { SeasonId } from '../domain/season-id.js';
import { WeekOf } from '../domain/week-of.js';
import { Session } from '../domain/session.js';
import { SessionId } from '../domain/session-id.js';

const NOW = new Date('2026-11-25T04:00:00Z');
function w(week: string) {
  return WeekOf.parse(week);
}

const seasonInGroup1 = Season.restore({
  id: SeasonId.of('S1'),
  groupId: 'G1',
  firstWeek: w('2026-W48'),
  count: 3,
  memberIds: [],
  pausedWeeks: [],
});
const seasonInGroup2 = Season.restore({
  id: SeasonId.of('S2'),
  groupId: 'G2',
  firstWeek: w('2026-W48'),
  count: 3,
  memberIds: [],
  pausedWeeks: [],
});
const sessionInGroup1 = Session.restore({
  id: SessionId.of('G1', w('2026-W48')),
  attendances: [],
});

const expectCurrenSessionOpened = async (
  resolver: CurrentSessionResolver,
  isNew: boolean,
  time: Date = NOW,
) => {
  const session = await resolver.resolve('G1', time);
  expect(session).toMatchObject({
    kind: 'open',
    week: w('2026-W48'),
    isNew,
  });
};

describe('CurrentSessionResolver', () => {
  describe('No Season Found', () => {
    it('opens new session', async () => {
      const resolver = new CurrentSessionResolver(
        InMemorySessionRepository.with(),
        InMemorySeasonRepository.empty(),
      );

      await expectCurrenSessionOpened(resolver, true);
    });

    it('session already exists', async () => {
      const resolver = new CurrentSessionResolver(
        InMemorySessionRepository.with(sessionInGroup1),
        InMemorySeasonRepository.empty(),
      );

      await expectCurrenSessionOpened(resolver, false);
    });
  });

  describe('Not In Season', () => {
    it('opens new session', async () => {
      const resolver = new CurrentSessionResolver(
        InMemorySessionRepository.with(),
        InMemorySeasonRepository.with(seasonInGroup1),
      );

      await expectCurrenSessionOpened(
        resolver,
        true,
        new Date('2026-11-24T04:00:00Z'),
      );
    });

    it('session already exists', async () => {
      const resolver = new CurrentSessionResolver(
        InMemorySessionRepository.with(sessionInGroup1),
        InMemorySeasonRepository.with(seasonInGroup1),
      );

      await expectCurrenSessionOpened(
        resolver,
        false,
        new Date('2026-11-24T04:00:00Z'),
      );
    });
  });

  it('new session created', async () => {
    const resolver = new CurrentSessionResolver(
      InMemorySessionRepository.with(),
      InMemorySeasonRepository.with(seasonInGroup1, seasonInGroup2),
    );

    const session = await resolver.resolve('G1', NOW);
    expect(session).toMatchObject(
      expect.objectContaining({
        kind: 'open',
        isNew: true,
        week: w('2026-W48'),
      }),
    );
  });

  it('session already exists', async () => {
    const resolver = new CurrentSessionResolver(
      InMemorySessionRepository.with(sessionInGroup1),
      InMemorySeasonRepository.with(seasonInGroup1),
    );

    const session = await resolver.resolve('G1', NOW);
    expect(session).toMatchObject(
      expect.objectContaining({
        kind: 'open',
        isNew: false,
        week: w('2026-W48'),
      }),
    );
  });
});

import { CurrentSessionResolver } from './current-session-resolver.js';
import { InMemorySessionRepository } from '../infrastructure/in-memory-session.repository.js';
import { InMemorySeasonRepository } from '../infrastructure/in-memory-season.repository.js';
import { Season } from '../domain/season.js';
import { SeasonId } from '../domain/season-id.js';
import { WeekOf } from '../domain/week-of.js';
import { Session } from '../domain/session.js';
import { SessionId } from '../domain/session-id.js';

// 2026-W48
const NOW = new Date('2026-11-25T04:00:00Z');
function w(week: string) {
  return WeekOf.parse(week);
}

const seasonInGroup1 = (
  overrides: Partial<Parameters<typeof Season.restore>[0]> = {},
) =>
  Season.restore({
    id: SeasonId.of('S1'),
    groupId: 'G1',
    firstWeek: w('2026-W48'),
    count: 3,
    memberIds: [],
    pausedWeeks: [],
    ...overrides,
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
    const seasonRepository = InMemorySeasonRepository.with(
      seasonInGroup1({ firstWeek: w('2026-W49') }),
    );
    it('opens new session', async () => {
      const resolver = new CurrentSessionResolver(
        InMemorySessionRepository.with(),
        seasonRepository,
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
        seasonRepository,
      );

      await expectCurrenSessionOpened(
        resolver,
        false,
        new Date('2026-11-24T04:00:00Z'),
      );
    });
  });

  it('returns paused session', async () => {
    const resolver = new CurrentSessionResolver(
      InMemorySessionRepository.empty(),
      InMemorySeasonRepository.with(
        Season.restore({
          id: SeasonId.of('S1'),
          groupId: 'G1',
          firstWeek: w('2026-W48'),
          count: 3,
          memberIds: [],
          pausedWeeks: [w('2026-W48')],
        }),
      ),
    );

    const session = await resolver.resolve('G1', NOW);
    expect(session).toMatchObject({
      kind: 'paused',
      week: w('2026-W48'),
    });
  });
});

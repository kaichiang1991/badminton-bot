import { RosterAssembler } from './roster-assembler.js';
import { InMemoryPlayerRepository } from '../infrastructure/in-memory-player.repository.js';
import { Player } from '../domain/player.js';
import { PlayerId } from '../domain/player-id.js';
import { Session } from '../domain/session.js';
import { SessionId } from '../domain/session-id.js';
import { WeekOf } from '../domain/week-of.js';

const NOW = new Date('2026-11-25T04:00:00Z');
const LATER = new Date('2026-11-25T05:00:00Z');

const player = (id: string, displayName: string) =>
  Player.restore({
    id: PlayerId.of(id),
    groupId: 'G1',
    displayName,
    lineUserId: null,
  });

const ids = (...values: string[]) => values.map(PlayerId.of);

/** 開場時自動報名 seasonMemberIds，之後 walkInIds 依序報名 */
const sessionWith = (seasonMemberIds: string[], walkInIds: string[] = []) => {
  const session = Session.open(
    SessionId.of('G1', WeekOf.parse('2026-W48')),
    NOW,
    ids(...seasonMemberIds),
  );
  for (const id of walkInIds) {
    session.register(PlayerId.of(id), LATER);
  }
  return session;
};

const assemblerWith = (...players: Player[]) =>
  new RosterAssembler(InMemoryPlayerRepository.with(...players));

describe('RosterAssembler', () => {
  describe('on a season play week', () => {
    it('marks players who are not season members as walk-ins', async () => {
      const assembler = assemblerWith(
        player('P1', 'SeasonA'),
        player('P2', 'SeasonB'),
        player('P3', 'Guest'),
      );

      const result = await assembler.assemble(
        sessionWith(['P1', 'P2'], ['P3']),
        ids('P1', 'P2'),
      );

      expect(result).toEqual({
        roster: [
          { name: 'SeasonA', walkIn: false },
          { name: 'SeasonB', walkIn: false },
          { name: 'Guest', walkIn: true },
        ],
        absentees: [],
      });
    });

    it('lists season members who are not on the roster as absentees, in member order', async () => {
      const assembler = assemblerWith(
        player('P1', 'SeasonA'),
        player('P2', 'SeasonB'),
        player('P3', 'SeasonC'),
      );
      const session = sessionWith(['P1', 'P2', 'P3']);
      session.cancel(PlayerId.of('P3'), LATER);
      session.cancel(PlayerId.of('P1'), LATER);

      const result = await assembler.assemble(session, ids('P1', 'P2', 'P3'));

      expect(result).toEqual({
        roster: [{ name: 'SeasonB', walkIn: false }],
        absentees: ['SeasonA', 'SeasonC'],
      });
    });

    it('lists season members before walk-ins, each group in registration order', async () => {
      const assembler = assemblerWith(
        player('P1', 'SeasonA'),
        player('P2', 'SeasonB'),
        player('P3', 'GuestA'),
        player('P4', 'GuestB'),
      );
      // 臨打先報名，季租成員之後才被加進這一場（例如開場後才 /add）
      const session = sessionWith([], ['P3', 'P2', 'P4', 'P1']);

      const result = await assembler.assemble(session, ids('P1', 'P2'));

      expect(result.roster).toEqual([
        { name: 'SeasonB', walkIn: false },
        { name: 'SeasonA', walkIn: false },
        { name: 'GuestA', walkIn: true },
        { name: 'GuestB', walkIn: true },
      ]);
    });

    it('marks everyone as a walk-in when the season has no members', async () => {
      const assembler = assemblerWith(player('P1', 'Guest'));

      const result = await assembler.assemble(sessionWith([], ['P1']), []);

      expect(result).toEqual({
        roster: [{ name: 'Guest', walkIn: true }],
        absentees: [],
      });
    });

    it('throws when an absent season member has no Player', async () => {
      const assembler = assemblerWith();

      await expect(
        assembler.assemble(sessionWith([]), ids('GONE')),
      ).rejects.toThrow('Player not found: GONE');
    });
  });

  describe('when the week is not a season play week', () => {
    it('marks nobody as a walk-in and has no absentees', async () => {
      const assembler = assemblerWith(player('P1', 'Guest'));

      const result = await assembler.assemble(sessionWith([], ['P1']), null);

      expect(result).toEqual({
        roster: [{ name: 'Guest', walkIn: false }],
        absentees: [],
      });
    });
  });

  it('keeps the registration order, not the repository order', async () => {
    const assembler = assemblerWith(
      player('P2', 'Second'),
      player('P1', 'First'),
    );

    const result = await assembler.assemble(
      sessionWith([], ['P1', 'P2']),
      null,
    );

    expect(result.roster.map((entry) => entry.name)).toEqual([
      'First',
      'Second',
    ]);
  });

  it('throws when someone on the roster has no Player', async () => {
    const assembler = assemblerWith();

    await expect(
      assembler.assemble(sessionWith([], ['GONE']), null),
    ).rejects.toThrow('Player not found: GONE');
  });
});

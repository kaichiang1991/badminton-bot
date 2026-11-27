import { CancelAttendanceInput } from './cancel-attendance.input.js';
import { InMemorySessionRepository } from '../infrastructure/in-memory-session.repository.js';
import { InMemoryPlayerRepository } from '../infrastructure/in-memory-player.repository.js';
import { Session } from '../domain/session.js';
import { SessionId } from '../domain/session-id.js';
import { WeekOf } from '../domain/week-of.js';
import { Player } from '../domain/player.js';
import { PlayerId } from '../domain/player-id.js';
import { Attendance } from '../domain/attendance.js';
import { CancelAttendanceUseCase } from './cancel-attendance.use-case.js';

const NOW = new Date('2026-11-25T04:00:00Z');
const input = (kind: CancelAttendanceInput['target']['kind']) =>
  kind === 'self'
    ? CancelAttendanceInput.self({
        groupId: 'G1',
        lineUserId: 'L1',
        now: NOW,
      })
    : CancelAttendanceInput.guest({
        groupId: 'G1',
        guestName: 'Guest',
        now: NOW,
      });

let useCase: CancelAttendanceUseCase;
const sessionWithNoRoster = Session.open(
  SessionId.of('G1', WeekOf.parse('2026-W48')),
  NOW,
);
const memberPlayer = Player.createWithLineUser({
  id: PlayerId.of('P1'),
  groupId: 'G1',
  displayName: 'Member',
  lineUserId: 'L1',
  now: NOW,
});
const guestPlayer = Player.createByName({
  id: PlayerId.of('P2'),
  groupId: 'G1',
  displayName: 'Guest',
  now: NOW,
});

describe('CancelAttendanceUseCase', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("returns 'not-registered' when the player hasn't registered", async () => {
    useCase = new CancelAttendanceUseCase(
      InMemorySessionRepository.with(sessionWithNoRoster),
      InMemoryPlayerRepository.empty(),
    );

    const result = await useCase.execute(input('self'));

    expect(result.status).toBe('not-registered');
    expect(result.playerName).toBeNull();
    expect(result.roster).toEqual([]);
  });

  it("uses the name from the command as playerName when the guest doesn't exist", async () => {
    useCase = new CancelAttendanceUseCase(
      InMemorySessionRepository.with(sessionWithNoRoster),
      InMemoryPlayerRepository.empty(),
    );

    const result = await useCase.execute(input('guest'));

    expect(result.status).toBe('not-registered');
    expect(result.playerName).toBe('Guest');
  });

  it("returns 'canceled' and roster after canceling when player(member) has registered", async () => {
    useCase = new CancelAttendanceUseCase(
      InMemorySessionRepository.with(
        Session.restore({
          id: SessionId.of('G1', WeekOf.parse('2026-W48')),
          attendances: [Attendance.of(memberPlayer.id, NOW)],
        }),
      ),
      InMemoryPlayerRepository.with(memberPlayer),
    );

    const result = await useCase.execute(input('self'));

    expect(result.status).toBe('canceled');
    expect(result.playerName).toBe(memberPlayer.displayName);
    expect(result.roster).toEqual([]);
  });

  it("returns 'canceled' and roster after canceling when player(guest) has registered", async () => {
    useCase = new CancelAttendanceUseCase(
      InMemorySessionRepository.with(
        Session.restore({
          id: SessionId.of('G1', WeekOf.parse('2026-W48')),
          attendances: [Attendance.of(guestPlayer.id, NOW)],
        }),
      ),
      InMemoryPlayerRepository.with(guestPlayer),
    );

    const result = await useCase.execute(input('guest'));

    expect(result.status).toBe('canceled');
    expect(result.playerName).toBe(guestPlayer.displayName);
    expect(result.roster).toEqual([]);
  });

  it('returns remain roster after canceling', async () => {
    useCase = new CancelAttendanceUseCase(
      InMemorySessionRepository.with(
        Session.restore({
          id: SessionId.of('G1', WeekOf.parse('2026-W48')),
          attendances: [
            Attendance.of(memberPlayer.id, NOW),
            Attendance.of(guestPlayer.id, NOW),
          ],
        }),
      ),
      InMemoryPlayerRepository.with(memberPlayer, guestPlayer),
    );

    const result = await useCase.execute(input('self'));

    expect(result.status).toBe('canceled');
    expect(result.roster).toEqual([guestPlayer.displayName]);
  });

  it("returns 'not-registered' when the player exists but is not in this week's roster", async () => {
    const sessionRepository = InMemorySessionRepository.with(
      Session.restore({
        id: SessionId.of('G1', WeekOf.parse('2026-W48')),
        attendances: [Attendance.of(guestPlayer.id, NOW)],
      }),
    );
    const save = vi.spyOn(sessionRepository, 'save');
    useCase = new CancelAttendanceUseCase(
      sessionRepository,
      InMemoryPlayerRepository.with(memberPlayer, guestPlayer),
    );

    const result = await useCase.execute(input('self'));

    expect(result.status).toBe('not-registered');
    expect(result.playerName).toBe(memberPlayer.displayName);
    expect(result.roster).toEqual([guestPlayer.displayName]);
    expect(save).not.toHaveBeenCalled();
  });

  it("returns 'not-registered' with empty roster when the player exists but this week's session hasn't been opened", async () => {
    const sessionRepository = InMemorySessionRepository.empty();
    useCase = new CancelAttendanceUseCase(
      sessionRepository,
      InMemoryPlayerRepository.with(memberPlayer),
    );

    const result = await useCase.execute(input('self'));

    expect(result.status).toBe('not-registered');
    expect(result.roster).toEqual([]);
    expect(
      await sessionRepository.findById(
        SessionId.of('G1', WeekOf.parse('2026-W48')),
      ),
    ).toBeNull();
  });

  it("doesn't open a session when this week's session doesn't exist", async () => {
    const open = vi.spyOn(Session, 'open');
    useCase = new CancelAttendanceUseCase(
      InMemorySessionRepository.empty(),
      InMemoryPlayerRepository.with(memberPlayer),
    );

    await useCase.execute(input('self'));

    expect(open).not.toHaveBeenCalled();
  });
});

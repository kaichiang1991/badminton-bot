import { CancelAttendanceInput } from './cancel-attendance.input.js';
import { UseCase } from '../../../shared/application/index.js';
import { CancelAttendanceResult } from './cancel-attendance.result.js';
import { InMemorySessionRepository } from '../infrastructure/in-memory-session.repository.js';
import { InMemoryPlayerRepository } from '../infrastructure/in-memory-player.repository.js';
import { Session } from '../domain/session.js';
import { SessionId } from '../domain/session-id.js';
import { WeekOf } from '../domain/week-of.js';
import { SessionRepository } from '../domain/ports/session.repository.js';
import { PlayerRepository } from '../domain/ports/player.repository.js';

class CancelAttendanceUseCase implements UseCase<
  CancelAttendanceInput,
  CancelAttendanceResult
> {
  constructor(
    private readonly sessionRepository: SessionRepository,
    private readonly playerRepository: PlayerRepository,
  ) {}

  execute(input: CancelAttendanceInput): CancelAttendanceResult {
    throw new Error('Method not implemented.');
  }
}

const NOW = new Date('2026-11-25T04:00:00Z');
const input = (kind: CancelAttendanceInput['kind']) =>
  kind === 'self'
    ? CancelAttendanceInput.self({
        groupId: 'G1',
        lineUserId: 'L1',
        now: NOW,
      })
    : CancelAttendanceInput.guest({
        groupId: 'G1',
        name: 'Guest',
        now: NOW,
      });

let useCase: CancelAttendanceUseCase;
const sessionWithNoRoster = Session.open(
  SessionId.of('G1', WeekOf.parse('2026-W48')),
  NOW,
);

describe('CancelAttendanceUseCase', () => {
  it("returns 'not-registered' when the player hasn't registered", async () => {
    useCase = new CancelAttendanceUseCase(
      InMemorySessionRepository.with(sessionWithNoRoster),
      InMemoryPlayerRepository.empty(),
    );

    const result = await useCase.execute(input('self'));

    expect(result.status).toBe('not-registered');
    expect(result.roster).toEqual([]);
  });
});

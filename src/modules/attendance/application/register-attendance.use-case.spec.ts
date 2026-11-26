import { RegisterAttendanceInput } from './register-attendance.input.js';
import { SessionRepository } from '../domain/ports/session.repository.js';
import { Session } from '../domain/session.js';
import { SessionId } from '../domain/session-id.js';
import { UseCase } from '../../../shared/application/index.js';
import { WeekOf } from '../domain/week-of.js';

class RegisterAttendanceUseCase implements UseCase<
  RegisterAttendanceInput,
  any
> {
  constructor(private readonly sessionRepository: SessionRepository) {}

  execute(input: RegisterAttendanceInput) {}
}

const input = (kind: RegisterAttendanceInput['kind']) =>
  kind === 'self'
    ? RegisterAttendanceInput.self({
        groupId: 'G1',
        lineUserId: 'L1',
        displayName: 'MemberName',
        now: new Date(),
      })
    : RegisterAttendanceInput.guest({
        groupId: 'G1',
        guestName: 'Guest',
        now: new Date(),
      });

class FakeSessionRepository extends SessionRepository {
  private sessionMap: Map<Session['id'], Session>;
  private constructor(sessions: Session[]) {
    super();
    this.sessionMap = new Map(sessions.map((s) => [s.id, s]));
  }

  static with(...sessions: Session[]): SessionRepository {
    return new FakeSessionRepository(sessions);
  }

  async findById(id: SessionId): Promise<Session | null> {
    return this.sessionMap.get(id) ?? null;
  }
  async save(session: Session): Promise<void> {
    this.sessionMap.set(session.id, session);
  }
}

describe('RegisterAttendanceUseCase', () => {
  describe('session', () => {
    it('returns null when no session found', () => {
      const sessionRepository = FakeSessionRepository.with();
      const useCase = new RegisterAttendanceUseCase(sessionRepository);
      const result = useCase.execute(input('self'));

      expect(sessionRepository.findById).toHaveBeenCalled();
      expect(result).toBeNull();
    });
  });

  // todo
  it.todo('register self');
  it.todo('register guest');
});

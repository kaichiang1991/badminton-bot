import { SessionRepository } from '../domain/ports/session.repository.js';
import { SessionId } from '../domain/session-id.js';
import { Session } from '../domain/session.js';

export class InMemorySessionRepository extends SessionRepository {
  private sessionMap: Map<string, Session> = new Map();

  private constructor(sessions: Session[]) {
    super();
    this.sessionMap = new Map(sessions.map((s) => [s.id.toString(), s]));
  }

  static with(...sessions: Session[]): InMemorySessionRepository {
    return new InMemorySessionRepository(sessions);
  }

  static empty(): InMemorySessionRepository {
    return new InMemorySessionRepository([]);
  }

  async findById(id: SessionId): Promise<Session | null> {
    return this.sessionMap.get(id.toString()) ?? null;
  }

  async save(session: Session): Promise<void> {
    this.sessionMap.set(session.id.toString(), session);
  }
}

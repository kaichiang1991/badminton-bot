import { Session } from '../session.js';
import { SessionId } from '../session-id.js';

export abstract class SessionRepository {
  abstract findById(id: SessionId): Promise<Session | null>;

  abstract save(session: Session): Promise<void>;
}

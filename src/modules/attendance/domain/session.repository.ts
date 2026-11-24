import { SessionId } from './session-id.js';
import { Session } from './session.js';

export interface SessionRepository {
  findById(id: SessionId): Promise<Session | null>;
  save(session: Session): Promise<void>;
}

export const SESSION_REPOSITORY = Symbol('SESSION_REPOSITORY');

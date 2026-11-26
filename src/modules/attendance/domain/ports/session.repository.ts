import { Session } from '../session.js';

export abstract class SessionRepository {
  abstract findById(id: string): Promise<Session | null>;

  abstract save(session: Session): Promise<void>;
}

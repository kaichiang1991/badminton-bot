import { Injectable } from '@nestjs/common';
import { SessionId } from '../domain/session-id.js';
import { Session } from '../domain/session.js';
import { SessionRepository } from '../domain/session.repository.js';

/** 開發和測試用。正式環境換成 Postgres 實作。 */
@Injectable()
export class InMemorySessionRepository implements SessionRepository {
  private readonly store = new Map<string, Session>();

  async findById(id: SessionId): Promise<Session | null> {
    return this.store.get(id.value) ?? null;
  }

  async save(session: Session): Promise<void> {
    this.store.set(session.id.value, session);
  }
}

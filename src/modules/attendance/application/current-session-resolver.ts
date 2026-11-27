import { Session } from '../domain/session.js';
import { WeekOf } from '../domain/week-of.js';
import { Injectable } from '@nestjs/common';
import { SessionRepository } from '../domain/ports/session.repository.js';
import { SeasonRepository } from '../domain/ports/season.repository.js';
import { SessionId } from '../domain/session-id.js';
import { PLAY_SCHEDULE } from '../domain/play-schedule.js';

export type CurrentSession =
  | { kind: 'paused'; week: WeekOf }
  | { kind: 'open'; week: WeekOf; session: Session; isNew: boolean };

@Injectable()
export class CurrentSessionResolver {
  constructor(
    private readonly sessionRepository: SessionRepository,
    private readonly seasonRepository: SeasonRepository,
  ) {}

  async resolve(groupId: string, now: Date): Promise<CurrentSession> {
    const week = PLAY_SCHEDULE.sessionWeekFor(now);
    let sessionId = SessionId.of(groupId, week);
    const session = await this.sessionRepository.findById(sessionId);

    if (!session) {
      return {
        kind: 'open',
        isNew: true,
        session: Session.open(sessionId, now),
        week,
      };
    }

    return {
      kind: 'open',
      week: WeekOf.parse('2026-W48'),
      session,
      isNew: false,
    };
  }
}

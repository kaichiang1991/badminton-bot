import { Session } from '../domain/session.js';
import { WeekOf } from '../domain/week-of.js';
import { Injectable } from '@nestjs/common';
import { SessionRepository } from '../domain/ports/session.repository.js';
import { SeasonRepository } from '../domain/ports/season.repository.js';
import { SessionId } from '../domain/session-id.js';
import { PLAY_SCHEDULE } from '../domain/play-schedule.js';
import { SessionOpened } from '../domain/session-events.js';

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
    const session =
      (await this.sessionRepository.findById(sessionId)) ??
      Session.open(sessionId, now);
    const season = await this.seasonRepository.findCurrent(groupId, week);
    const hasOpenEvent = session
      .pullEvents()
      .some((event) => event instanceof SessionOpened);

    if (!season) {
      return this.resolveOpenSession(!!hasOpenEvent, week, session);
    }

    return season.isPaused(week)
      ? this.resolvePausedSession(week)
      : this.resolveOpenSession(!!hasOpenEvent, week, session);
  }

  private resolveOpenSession(
    isNew: boolean,
    week: WeekOf,
    session: Session,
  ): CurrentSession {
    return {
      kind: 'open',
      isNew,
      week,
      session,
    };
  }

  private resolvePausedSession(week: WeekOf): CurrentSession {
    return {
      kind: 'paused',
      week,
    };
  }
}

import { Session } from '../domain/session.js';
import { WeekOf } from '../domain/week-of.js';
import { Injectable } from '@nestjs/common';
import { SessionRepository } from '../domain/ports/session.repository.js';
import { SeasonRepository } from '../domain/ports/season.repository.js';
import { SessionId } from '../domain/session-id.js';
import { PLAY_SCHEDULE } from '../domain/play-schedule.js';
import { PlayerId } from '../domain/player-id.js';

export type CurrentSession =
  | { kind: 'paused'; week: WeekOf }
  | {
      kind: 'open';
      week: WeekOf;
      session: Session;
      isNew: boolean;
      /** 這週的季租成員；`null` 代表這週不是季的打球週（沒有季、季還沒開始） */
      seasonMemberIds: PlayerId[] | null;
    };

@Injectable()
export class CurrentSessionResolver {
  constructor(
    private readonly sessionRepository: SessionRepository,
    private readonly seasonRepository: SeasonRepository,
  ) {}

  async resolve(groupId: string, now: Date): Promise<CurrentSession> {
    const week = PLAY_SCHEDULE.sessionWeekFor(now);
    const sessionId = SessionId.of(groupId, week);
    const season = await this.seasonRepository.findCurrent(groupId, week);

    if (season?.isPaused(week)) {
      return this.resolvePausedSession(week);
    }

    const seasonMemberIds = season?.isPlayWeek(week) ? season.memberIds : null;

    const existingSession = await this.sessionRepository.findById(sessionId);
    const session =
      existingSession ?? Session.open(sessionId, now, seasonMemberIds ?? []);

    if (!existingSession) {
      await this.sessionRepository.save(session);
    }

    return this.resolveOpenSession(
      week,
      session,
      !existingSession,
      seasonMemberIds,
    );
  }

  private resolveOpenSession(
    week: WeekOf,
    session: Session,
    isNewSession: boolean,
    seasonMemberIds: PlayerId[] | null,
  ): CurrentSession {
    return {
      kind: 'open',
      isNew: isNewSession,
      week,
      session,
      seasonMemberIds,
    };
  }

  private resolvePausedSession(week: WeekOf): CurrentSession {
    return {
      kind: 'paused',
      week,
    };
  }
}

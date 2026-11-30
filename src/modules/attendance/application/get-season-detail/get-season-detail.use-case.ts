import { UseCase } from '../../../../shared/application/index.js';
import { GetSeasonDetailInput } from './get-season-detail.input.js';
import { GetSeasonDetailResult } from './get-season-detail.result.js';
import { SeasonRepository } from '../../domain/ports/season.repository.js';
import { PlayerRepository } from '../../domain/ports/player.repository.js';
import { PLAY_SCHEDULE } from '../../domain/play-schedule.js';
import { Season } from '../../domain/season.js';
import { WeekOf } from '../../domain/week-of.js';
import { PlayerId } from '../../domain/player-id.js';
import { Injectable } from '@nestjs/common';

@Injectable()
export class GetSeasonDetailUseCase implements UseCase<
  GetSeasonDetailInput,
  Promise<GetSeasonDetailResult>
> {
  constructor(
    private readonly seasonRepository: SeasonRepository,
    private readonly playerRepository: PlayerRepository,
  ) {}

  async execute(input: GetSeasonDetailInput): Promise<GetSeasonDetailResult> {
    const week = PLAY_SCHEDULE.sessionWeekFor(input.now);

    const season = await this.seasonRepository.findCurrent(input.groupId, week);

    if (!season) {
      return { status: 'no-season' };
    }

    return this.toResult(season, week);
  }

  private async toResult(
    season: Season,
    currentWeek: WeekOf,
  ): Promise<GetSeasonDetailResult> {
    const players = await this.playerRepository.findAllByIds(season.memberIds);

    const nameOf = (memberId: PlayerId) => {
      const player = players.find((p) => p.id.equals(memberId));
      if (!player) {
        throw new Error(`Player not found: ${memberId.value}`);
      }
      return player.displayName;
    };

    return {
      status: 'found',
      startDate: this.formatDateOfPlaySchedule(season.firstWeek),
      lastDate: this.formatDateOfPlaySchedule(season.lastWeek),
      pausedDates: season.pausedWeeks.map((week) =>
        this.formatDateOfPlaySchedule(week),
      ),
      remainingCount: season.remainCount(currentWeek),
      members: season.memberIds.map(nameOf),
    };
  }

  private formatDateOfPlaySchedule(week: WeekOf): string {
    return PLAY_SCHEDULE.playDateOf(week);
  }
}

import { UseCase } from '../../../../shared/application/index.js';
import { OpenSeasonInput } from './open-season.input.js';
import { OpenSeasonResult } from './open-season.result.js';
import { SeasonRepository } from '../../domain/ports/season.repository.js';
import { SeasonIdGenerator } from '../ports/season-id-generator.js';
import { PLAY_SCHEDULE } from '../../domain/play-schedule.js';
import { startOfTaipeiDay } from '../../domain/taipei-time.js';
import { Season } from '../../domain/season.js';
import { Injectable } from '@nestjs/common';

@Injectable()
export class OpenSeasonUseCase implements UseCase<
  OpenSeasonInput,
  Promise<OpenSeasonResult>
> {
  constructor(
    private readonly seasonRepository: SeasonRepository,
    private readonly seasonIdGenerator: SeasonIdGenerator,
  ) {}

  async execute(input: OpenSeasonInput): Promise<OpenSeasonResult> {
    const firstWeek = PLAY_SCHEDULE.sessionWeekFor(
      startOfTaipeiDay(input.startDate),
    );

    const currentWeek = PLAY_SCHEDULE.sessionWeekFor(input.now);
    const existing = await this.seasonRepository.findCurrent(
      input.groupId,
      currentWeek,
    );
    if (existing) {
      return { status: 'season-exists' };
    }

    const seasonId = this.seasonIdGenerator.next();
    const season = Season.open({
      id: seasonId,
      groupId: input.groupId,
      firstWeek,
      count: input.count,
      now: input.now,
    });

    await this.seasonRepository.save(season);

    return {
      status: 'opened',
      firstDate: PLAY_SCHEDULE.playDateOf(firstWeek),
      count: input.count,
    };
  }
}

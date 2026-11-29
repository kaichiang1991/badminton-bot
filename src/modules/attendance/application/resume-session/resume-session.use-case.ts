import { Injectable } from '@nestjs/common';
import { UseCase } from '../../../../shared/application/index.js';
import { PLAY_SCHEDULE } from '../../domain/play-schedule.js';
import { SeasonRepository } from '../../domain/ports/season.repository.js';
import { CannotResumeError } from '../../domain/season-errors.js';
import { ResumeSessionInput } from './resume-session.input.js';
import { ResumeSessionResult } from './resume-session.result.js';

/**
 * `/resume`：取消某一週的暫停。那週重新算季的次數，最後一場往前移回來。
 *
 * 跟 `/pause` 一樣只改 `Season`，不動 `Session`：暫停前場次已開的話，原本的名單直接沿用；
 * 還沒開的話，之後有人 `+1` / `-1` 時由 `CurrentSessionResolver` 照常開場。
 */
@Injectable()
export class ResumeSessionUseCase implements UseCase<
  ResumeSessionInput,
  Promise<ResumeSessionResult>
> {
  constructor(private readonly seasonRepository: SeasonRepository) {}

  async execute(input: ResumeSessionInput): Promise<ResumeSessionResult> {
    const currentWeek = PLAY_SCHEDULE.sessionWeekFor(input.now);
    const season = await this.seasonRepository.findCurrent(
      input.groupId,
      currentWeek,
    );
    if (!season) {
      return { status: 'no-season' };
    }

    // 沒給日期就是目前場次那週；有給的話一定要是打球日（同 `/pause`）
    const week =
      input.date === null ? currentWeek : PLAY_SCHEDULE.playWeekOn(input.date);
    if (week === null) {
      // 上面 date 是 null 時 week 一定有值，會走到這裡的 date 一定是字串
      return { status: 'not-a-play-day', date: input.date! };
    }
    const playDate = PLAY_SCHEDULE.playDateOf(week);

    try {
      season.resume(week, currentWeek, input.now);
    } catch (e) {
      if (e instanceof CannotResumeError) {
        // reason（`not-paused` / `already-played`）和結果的 status 同名
        return { status: e.reason, playDate };
      }
      throw e;
    }

    await this.seasonRepository.save(season);

    return {
      status: 'resumed',
      playDate,
      lastDate: PLAY_SCHEDULE.playDateOf(season.lastWeek),
    };
  }
}

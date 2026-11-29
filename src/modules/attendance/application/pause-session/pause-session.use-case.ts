import { Injectable } from '@nestjs/common';
import { UseCase } from '../../../../shared/application/index.js';
import { PLAY_SCHEDULE } from '../../domain/play-schedule.js';
import { SeasonRepository } from '../../domain/ports/season.repository.js';
import {
  CannotPauseError,
  CannotPauseReason,
} from '../../domain/season-errors.js';
import {
  startOfTaipeiDay,
  taipeiIsoWeekday,
} from '../../domain/taipei-time.js';
import { WeekOf } from '../../domain/week-of.js';
import { PauseSessionInput } from './pause-session.input.js';
import { PauseSessionResult } from './pause-session.result.js';

/** `Season.pause` 丟的原因 → 結果的 `status`（`not-a-play-week` 對外叫 `outside-season`） */
const STATUS_OF = {
  'already-paused': 'already-paused',
  'not-a-play-week': 'outside-season',
  'already-played': 'already-played',
} as const satisfies Record<CannotPauseReason, PauseSessionResult['status']>;

/**
 * `/pause`：整團暫停某一週。那週不開場、不算季的次數，最後一場往後延。
 *
 * 只改 `Season`，不動 `Session`：場次已開的話報名資料保留但不再使用，
 * 之後那週的 `+1` / `-1` 由 `CurrentSessionResolver` 回 `paused`。
 */
@Injectable()
export class PauseSessionUseCase implements UseCase<
  PauseSessionInput,
  Promise<PauseSessionResult>
> {
  constructor(private readonly seasonRepository: SeasonRepository) {}

  async execute(input: PauseSessionInput): Promise<PauseSessionResult> {
    const currentWeek = PLAY_SCHEDULE.sessionWeekFor(input.now);
    const season = await this.seasonRepository.findCurrent(
      input.groupId,
      currentWeek,
    );
    if (!season) {
      return { status: 'no-season' };
    }

    // 沒給日期就是目前場次那週
    const week =
      input.date === null ? currentWeek : this.playWeekOf(input.date);
    if (week === null) {
      // 上面 date 是 null 時 week 一定有值，會走到這裡的 date 一定是字串
      return { status: 'not-a-play-day', date: input.date! };
    }
    const playDate = PLAY_SCHEDULE.playDateOf(week);

    try {
      season.pause(week, currentWeek, input.now);
    } catch (e) {
      if (e instanceof CannotPauseError) {
        return { status: STATUS_OF[e.reason], playDate };
      }
      throw e;
    }

    await this.seasonRepository.save(season);

    return {
      status: 'paused',
      playDate,
      lastDate: PLAY_SCHEDULE.playDateOf(season.lastWeek),
    };
  }

  /**
   * 日期所在的週；不是打球日回 `null`。
   * 不像 `/season` 的起始日會往後找打球日：暫停錯一週的代價比較高，寧可請使用者重下。
   */
  private playWeekOf(date: string): WeekOf | null {
    const day = startOfTaipeiDay(date);
    return taipeiIsoWeekday(day) === PLAY_SCHEDULE.playWeekDay
      ? WeekOf.containing(day)
      : null;
  }
}

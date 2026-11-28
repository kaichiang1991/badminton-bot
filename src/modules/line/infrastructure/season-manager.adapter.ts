import { Injectable } from '@nestjs/common';
import { OpenSeasonInput } from '../../attendance/application/open-season/open-season.input.js';
import { OpenSeasonUseCase } from '../../attendance/application/open-season/open-season.use-case.js';
import {
  SeasonManager,
  SeasonOpeningOutcome,
} from '../application/ports/season-manager.js';

/** 參數與結果的形狀和 attendance 一樣，直接把 `p` 傳進 input factory、結果直接回傳 */
@Injectable()
export class SeasonManagerAdapter extends SeasonManager {
  constructor(private readonly openSeasonUseCase: OpenSeasonUseCase) {
    super();
  }

  openSeason(p: {
    groupId: string;
    startDate: string;
    count: number;
    now: Date;
  }): Promise<SeasonOpeningOutcome> {
    return this.openSeasonUseCase.execute(OpenSeasonInput.of(p));
  }
}

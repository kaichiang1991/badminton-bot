import { Injectable } from '@nestjs/common';
import { AddSeasonMembersInput } from '../../attendance/application/add-season-members/add-season-members.input.js';
import { AddSeasonMembersUseCase } from '../../attendance/application/add-season-members/add-season-members.use-case.js';
import { OpenSeasonInput } from '../../attendance/application/open-season/open-season.input.js';
import { OpenSeasonUseCase } from '../../attendance/application/open-season/open-season.use-case.js';
import { PauseSessionInput } from '../../attendance/application/pause-session/pause-session.input.js';
import { PauseSessionUseCase } from '../../attendance/application/pause-session/pause-session.use-case.js';
import { ResumeSessionInput } from '../../attendance/application/resume-session/resume-session.input.js';
import { ResumeSessionUseCase } from '../../attendance/application/resume-session/resume-session.use-case.js';
import { GetSeasonDetailInput } from '../../attendance/application/get-season-detail/get-season-detail.input.js';
import { GetSeasonDetailUseCase } from '../../attendance/application/get-season-detail/get-season-detail.use-case.js';
import {
  GetSeasonDetailOutcome,
  SeasonManager,
  SeasonMembersAddingOutcome,
  SeasonOpeningOutcome,
  SeasonPausingOutcome,
  SeasonResumingOutcome,
} from '../application/ports/season-manager.js';

/** 參數與結果的形狀和 attendance 一樣，直接傳進 input factory、結果直接回傳 */
@Injectable()
export class SeasonManagerAdapter extends SeasonManager {
  constructor(
    private readonly openSeasonUseCase: OpenSeasonUseCase,
    private readonly addSeasonMembersUseCase: AddSeasonMembersUseCase,
    private readonly pauseSessionUseCase: PauseSessionUseCase,
    private readonly resumeSessionUseCase: ResumeSessionUseCase,
    private readonly getSeasonDetailUseCase: GetSeasonDetailUseCase,
  ) {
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

  addMembers(p: {
    groupId: string;
    members: { lineUserId: string; displayName: string }[];
    now: Date;
  }): Promise<SeasonMembersAddingOutcome> {
    return this.addSeasonMembersUseCase.execute(
      AddSeasonMembersInput.of(p.groupId, p.members, p.now),
    );
  }

  /** 有沒有日期在 attendance 是兩個 factory，這裡依 `date` 選 */
  pauseSession(p: {
    groupId: string;
    date: string | null;
    now: Date;
  }): Promise<SeasonPausingOutcome> {
    const { groupId, date, now } = p;
    return this.pauseSessionUseCase.execute(
      date === null
        ? PauseSessionInput.current({ groupId, now })
        : PauseSessionInput.onDate({ groupId, date, now }),
    );
  }

  resumeSession(p: {
    groupId: string;
    date: string | null;
    now: Date;
  }): Promise<SeasonResumingOutcome> {
    const { groupId, date, now } = p;
    return this.resumeSessionUseCase.execute(
      date === null
        ? ResumeSessionInput.current({ groupId, now })
        : ResumeSessionInput.onDate({ groupId, date, now }),
    );
  }

  showSeasonDetail(p: {
    groupId: string;
    now: Date;
  }): Promise<GetSeasonDetailOutcome> {
    return this.getSeasonDetailUseCase.execute(
      GetSeasonDetailInput.of(p.groupId, p.now),
    );
  }
}

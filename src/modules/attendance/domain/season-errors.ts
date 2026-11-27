/**
 * Season 不變條件被違反時丟的錯誤。
 * 做成具名 class：application 層要用 instanceof 分辨，再依 reason 決定回覆的文字。
 */
export class AlreadySeasonMemberError extends Error {
  constructor(readonly playerId: string) {
    super(`Player ${playerId} is already a season member`);
    this.name = 'AlreadySeasonMemberError';
  }
}

export type CannotPauseReason =
  'not-a-play-week' | 'already-paused' | 'already-played';
export class CannotPauseError extends Error {
  constructor(
    readonly week: string,
    readonly reason: CannotPauseReason,
  ) {
    super(`Cannot pause week ${week}: ${reason}`);
    this.name = 'CannotPauseError';
  }
}

export type CannotResumeReason = 'not-paused' | 'already-played';
export class CannotResumeError extends Error {
  constructor(
    readonly week: string,
    readonly reason: CannotResumeReason,
  ) {
    super(`Cannot resume week ${week}: ${reason}`);
    this.name = 'CannotResumeError';
  }
}

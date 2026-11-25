/**
 * Session 不變條件被違反時丟的錯誤。
 * 做成具名 class：application 層要用 instanceof 分辨，決定回覆的文字。
 */
export class AlreadyRegisteredError extends Error {
  constructor(readonly playerId: string) {
    super(`Player ${playerId} is already registered`);
    this.name = 'AlreadyRegisteredError';
  }
}

export class NotRegisteredError extends Error {
  constructor(readonly playerId: string) {
    super(`Player ${playerId} is not registered`);
    this.name = 'NotRegisteredError';
  }
}

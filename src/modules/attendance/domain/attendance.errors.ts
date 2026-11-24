/**
 * 違反 Session 不變條件時丟出的領域錯誤。
 * 用獨立的類別，讓 application 層可以分辨並轉成給使用者的回覆文字。
 */
export class AlreadyRegisteredError extends Error {
  constructor(readonly playerId: string) {
    super('這個球員本週已經報名');
    this.name = 'AlreadyRegisteredError';
  }
}

export class NotRegisteredError extends Error {
  constructor(readonly playerId: string) {
    super('這個球員本週沒有報名');
    this.name = 'NotRegisteredError';
  }
}

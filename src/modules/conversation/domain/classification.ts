/**
 * 指令：會觸發其他 context 動作的訊息。
 * guestName 有值時代表「幫不在群組的人」報名 / 取消；沒有值代表發訊息的本人。
 */
export type Command =
  | { type: 'register'; guestName?: string }
  | { type: 'cancel'; guestName?: string }
  | { type: 'show-roster' };

/** 一則訊息的篩選結果。 */
export type Classification =
  | { kind: 'command'; command: Command }
  | { kind: 'reply'; text: string }
  | { kind: 'ignored' };

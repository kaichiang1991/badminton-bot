import { RosterEntryDto } from '../roster.dto.js';

export type CancelAttendanceResult =
  | {
      status: 'not-registered' | 'canceled';
      /**
       * 找得到 Player 用 repository 的名字；找不到時 guest 用指令裡的名字，
       * self 沒有名字可用（attendance 不認識 LINE profile）所以是 null
       */
      playerName: string | null;
      playDate: string;
      roster: RosterEntryDto[];
      /** 這週請假的季租成員 */
      absentees: string[];
    }
  | {
      status: 'paused';
      playDate: string;
      roster: [];
    };

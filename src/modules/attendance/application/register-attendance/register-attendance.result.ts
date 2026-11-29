import { RosterEntryDto } from '../roster.dto.js';

export type RegisterAttendanceResult =
  | {
      status: 'registered' | 'already-registered';
      playerName: string;
      position: number;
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

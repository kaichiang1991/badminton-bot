export type RegisterAttendanceResult =
  | {
      status: 'registered' | 'already-registered';
      playerName: string;
      position: number;
      playDate: string;
      roster: string[];
    }
  | {
      status: 'paused';
      playDate: string;
      roster: string[];
    };

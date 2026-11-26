export interface RegisterAttendanceResult {
  status: 'registered' | 'already-registered';
  playerName: string;
  position: number;
  playDate: string;
  roster: string[];
}

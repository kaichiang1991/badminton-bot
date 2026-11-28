export interface RegisterAttendanceResult {
  status: 'registered' | 'already-registered' | 'paused';
  playerName: string;
  position: number;
  playDate: string;
  roster: string[];
}

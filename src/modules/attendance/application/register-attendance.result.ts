export interface RegisterAttendanceResult {
  status: 'registered' | 'already-registered';
  playerName: string;
  position: number;
}

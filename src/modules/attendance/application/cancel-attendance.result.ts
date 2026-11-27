export interface CancelAttendanceResult {
  status: 'not-registered' | 'cancelled';
  playDate: string;
  roster: string[];
}

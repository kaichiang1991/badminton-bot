export interface CancelAttendanceResult {
  status: 'not-registered' | 'canceled';
  playDate: string;
  roster: string[];
}

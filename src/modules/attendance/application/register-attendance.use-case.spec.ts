import { RegisterAttendanceInput } from './register-attendance.input.js';

const input = (kind: RegisterAttendanceInput['kind']) =>
  kind === 'self'
    ? RegisterAttendanceInput.self({
        groupId: 'G1',
        lineUserId: 'L1',
        displayName: 'MemberName',
        now: new Date(),
      })
    : RegisterAttendanceInput.guest({
        groupId: 'G1',
        guestName: 'Guest',
        now: new Date(),
      });

describe('RegisterAttendanceUseCase', () => {
  // todo
  it.todo('register self');
  it.todo('register guest');
});

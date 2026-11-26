import {
  RegisterAttendanceInput,
  RegisterGuestInput,
  RegisterSelfInput,
} from './register-attendance.input.js';

const input = (kind: RegisterAttendanceInput['kind']) =>
  kind === 'self'
    ? RegisterSelfInput.of({
        groupId: 'G1',
        lineUserId: 'L1',
        displayName: 'MemberName',
        now: new Date(),
      })
    : RegisterGuestInput.of({
        groupId: 'G1',
        guestName: 'Guest',
        now: new Date(),
      });

describe('RegisterAttendanceUseCase', () => {
  // todo
  it.todo('register self');
  it.todo('register guest');
});

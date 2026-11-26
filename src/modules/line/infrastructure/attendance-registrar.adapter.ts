import {
  AttendanceRegistrar,
  RegistrationOutcome,
} from '../application/ports/attendance-registrar.js';
import { Injectable } from '@nestjs/common';
import { FindMemberUseCase } from '../../attendance/application/find-member.use-case.js';
import { FindMemberInput } from '../../attendance/application/find-member.input.js';
import { RegisterAttendanceUseCase } from '../../attendance/application/register-attendance.use-case.js';
import { RegisterAttendanceInput } from '../../attendance/application/register-attendance.input.js';

@Injectable()
export class AttendanceRegistrarAdapter extends AttendanceRegistrar {
  constructor(
    private readonly findMemberUseCase: FindMemberUseCase,
    private readonly registerAttendanceUseCase: RegisterAttendanceUseCase,
  ) {
    super();
  }

  async findMemberName(
    groupId: string,
    lineUserId: string,
  ): Promise<string | null> {
    return (
      (
        await this.findMemberUseCase.execute(
          FindMemberInput.of({ groupId, lineUserId }),
        )
      )?.displayName ?? null
    );
  }

  async registerSelf(p: {
    groupId: string;
    lineUserId: string;
    displayName: string;
    now: Date;
  }): Promise<RegistrationOutcome> {
    return await this.registerAttendanceUseCase.execute(
      RegisterAttendanceInput.self({
        ...p,
      }),
    );
  }

  registerGuest(p: {
    groupId: string;
    guestName: string;
    now: Date;
  }): Promise<RegistrationOutcome> {
    return this.registerAttendanceUseCase.execute(
      RegisterAttendanceInput.guest({
        ...p,
      }),
    );
  }
}

import {
  AttendanceRegistrar,
  CancellationOutcome,
  RegistrationOutcome,
} from '../application/ports/attendance-registrar.js';
import { Injectable } from '@nestjs/common';
import { FindPlayerByLineUserUseCase } from '../../attendance/application/find-player-by-line-user.use-case.js';
import { FindPlayerByLineUserInput } from '../../attendance/application/find-player-by-line-user.input.js';
import { RegisterAttendanceUseCase } from '../../attendance/application/register-attendance.use-case.js';
import { RegisterAttendanceInput } from '../../attendance/application/register-attendance.input.js';
import { CancelAttendanceUseCase } from '../../attendance/application/cancel-attendance.use-case.js';
import { CancelAttendanceInput } from '../../attendance/application/cancel-attendance.input.js';

@Injectable()
export class AttendanceRegistrarAdapter extends AttendanceRegistrar {
  constructor(
    private readonly findPlayerByLineUserUseCase: FindPlayerByLineUserUseCase,
    private readonly registerAttendanceUseCase: RegisterAttendanceUseCase,
    private readonly cancelAttendanceUseCase: CancelAttendanceUseCase,
  ) {
    super();
  }

  async findMemberName(
    groupId: string,
    lineUserId: string,
  ): Promise<string | null> {
    const player = await this.findPlayerByLineUserUseCase.execute(
      FindPlayerByLineUserInput.of({ groupId, lineUserId }),
    );
    return player?.displayName ?? null;
  }

  async registerSelf(p: {
    groupId: string;
    lineUserId: string;
    displayName: string;
    now: Date;
  }): Promise<RegistrationOutcome> {
    return this.registerAttendanceUseCase.execute(
      RegisterAttendanceInput.self(p),
    );
  }

  registerGuest(p: {
    groupId: string;
    guestName: string;
    now: Date;
  }): Promise<RegistrationOutcome> {
    return this.registerAttendanceUseCase.execute(
      RegisterAttendanceInput.proxy({
        groupId: p.groupId,
        name: p.guestName,
        now: p.now,
      }),
    );
  }

  cancelSelf(p: {
    groupId: string;
    lineUserId: string;
    now: Date;
  }): Promise<CancellationOutcome> {
    return this.cancelAttendanceUseCase.execute(CancelAttendanceInput.self(p));
  }

  cancelGuest(p: {
    groupId: string;
    guestName: string;
    now: Date;
  }): Promise<CancellationOutcome> {
    return this.cancelAttendanceUseCase.execute(
      CancelAttendanceInput.proxy({
        groupId: p.groupId,
        name: p.guestName,
        now: p.now,
      }),
    );
  }
}

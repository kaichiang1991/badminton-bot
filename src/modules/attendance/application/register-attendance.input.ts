export type RegisterTarget =
  | { kind: 'self'; lineUserId: string; displayName: string }
  | { kind: 'guest'; name: string };

export class RegisterAttendanceInput {
  private constructor(
    readonly groupId: string,
    readonly target: RegisterTarget,
    readonly now: Date,
  ) {}

  static self(p: {
    groupId: string;
    lineUserId: string;
    displayName: string;
    now: Date;
  }): RegisterAttendanceInput {
    return new RegisterAttendanceInput(
      p.groupId,
      { kind: 'self', lineUserId: p.lineUserId, displayName: p.displayName },
      p.now,
    );
  }

  static guest(p: {
    groupId: string;
    guestName: string;
    now: Date;
  }): RegisterAttendanceInput {
    return new RegisterAttendanceInput(
      p.groupId,
      { kind: 'guest', name: p.guestName },
      p.now,
    );
  }
}

export type RegisterTarget =
  | { kind: 'self'; lineUserId: string; displayName: string }
  | { kind: 'proxy'; name: string };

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

  /** 代報：用名字找人（`+1 小明`） */
  static proxy(p: {
    groupId: string;
    name: string;
    now: Date;
  }): RegisterAttendanceInput {
    return new RegisterAttendanceInput(
      p.groupId,
      { kind: 'proxy', name: p.name },
      p.now,
    );
  }
}

/**
 * 取消對象：本人用 LINE 帳號找人，代報用名字找人。
 * 本人不帶名字：取消不會建立 Player，找不到就是沒報名，不需要為了名字去打 LINE profile API
 */
export type CancelTarget =
  | { kind: 'self'; lineUserId: string }
  | { kind: 'guest'; name: string };

export class CancelAttendanceInput {
  private constructor(
    readonly groupId: string,
    readonly target: CancelTarget,
    readonly now: Date,
  ) {}

  static self(p: {
    groupId: string;
    lineUserId: string;
    now: Date;
  }): CancelAttendanceInput {
    return new CancelAttendanceInput(
      p.groupId,
      { kind: 'self', lineUserId: p.lineUserId },
      p.now,
    );
  }

  static guest(p: {
    groupId: string;
    guestName: string;
    now: Date;
  }): CancelAttendanceInput {
    return new CancelAttendanceInput(
      p.groupId,
      { kind: 'guest', name: p.guestName },
      p.now,
    );
  }
}

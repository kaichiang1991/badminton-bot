export class CancelAttendanceInput {
  readonly kind: 'self' | 'guest';
  readonly groupId: string;
  readonly lineUserId?: string;
  readonly name?: string;
  readonly now: Date;

  private constructor(
    kind: 'self' | 'guest',
    readonly params: {
      groupId: string;
      lineUserId?: string;
      name?: string;
      now: Date;
    },
  ) {
    this.kind = kind;
    this.groupId = params.groupId;
    this.lineUserId = params.lineUserId;
    this.name = params.name;
    this.now = params.now;
  }

  static self(p: {
    groupId: string;
    lineUserId: string;
    now: Date;
  }): CancelAttendanceInput {
    return new CancelAttendanceInput('self', {
      groupId: p.groupId,
      lineUserId: p.lineUserId,
      now: p.now,
    });
  }

  static guest(p: {
    groupId: string;
    name: string;
    now: Date;
  }): CancelAttendanceInput {
    return new CancelAttendanceInput('guest', {
      groupId: p.groupId,
      name: p.name,
      now: p.now,
    });
  }
}

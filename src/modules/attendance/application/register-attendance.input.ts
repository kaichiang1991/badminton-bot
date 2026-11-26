export class RegisterAttendanceInput {
  readonly kind: 'self' | 'guest';
  readonly groupId: string;
  readonly lineUserId?: string;
  readonly name: string;
  readonly now: Date;

  private constructor(
    kind: 'self' | 'guest',
    readonly params: {
      groupId: string;
      lineUserId?: string;
      name: string;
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
    displayName: string;
    now: Date;
  }) {
    return new RegisterAttendanceInput('self', {
      groupId: p.groupId,
      lineUserId: p.lineUserId,
      name: p.displayName,
      now: p.now,
    });
  }

  static guest(p: { groupId: string; guestName: string; now: Date }) {
    return new RegisterAttendanceInput('guest', {
      groupId: p.groupId,
      name: p.guestName,
      now: p.now,
    });
  }
}

export class RegisterAttendanceInput {
  readonly kind: 'self' | 'guest';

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

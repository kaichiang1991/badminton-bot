export class RegisterSelfInput {
  readonly kind = 'self';
  private constructor(
    readonly groupId: string,
    readonly lineUserId: string,
    readonly displayName: string,
    readonly now: Date,
  ) {}

  static of(p: {
    groupId: string;
    lineUserId: string;
    displayName: string;
    now: Date;
  }) {
    return new RegisterSelfInput(p.groupId, p.lineUserId, p.displayName, p.now);
  }
}

export class RegisterGuestInput {
  readonly kind = 'guest';
  private constructor(
    readonly groupId: string,
    readonly guestName: string,
    readonly now: Date,
  ) {}

  static of(p: { groupId: string; guestName: string; now: Date }) {
    return new RegisterGuestInput(p.groupId, p.guestName, p.now);
  }
}

export type RegisterAttendanceInput = RegisterSelfInput | RegisterGuestInput;

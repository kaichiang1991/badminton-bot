export interface RegistrationOutcome {
  status: 'registered' | 'already-registered';
  playerName: string;
  position: number;
  playDate: string;
  roster: string[];
}

export abstract class AttendanceRegistrar {
  abstract findMemberName(
    groupId: string,
    lineUserId: string,
  ): Promise<string | null>;

  abstract registerSelf(p: {
    groupId: string;
    lineUserId: string;
    displayName: string;
    now: Date;
  }): Promise<RegistrationOutcome>;

  abstract registerGuest(p: {
    groupId: string;
    guestName: string;
    now: Date;
  }): Promise<RegistrationOutcome>;
}

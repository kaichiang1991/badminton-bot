export interface RegistrationOutcome {
  status: 'registered' | 'already-registered';
  playerName: string;
  position: number;
  playDate: string;
  roster: string[];
}

export interface CancellationOutcome {
  status: 'not-registered' | 'canceled';
  playerName: string | null;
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

  abstract cancelSelf(p: {
    groupId: string;
    lineUserId: string;
    now: Date;
  }): Promise<CancellationOutcome>;

  abstract cancelGuest(p: {
    groupId: string;
    guestName: string;
    now: Date;
  }): Promise<CancellationOutcome>;
}

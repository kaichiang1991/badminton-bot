export type RegistrationOutcome =
  | {
      status: 'registered' | 'already-registered';
      playerName: string;
      position: number;
      playDate: string;
      roster: string[];
    }
  | {
      status: 'paused';
      playDate: string;
      roster: string[];
    };

export type CancellationOutcome =
  | {
      status: 'not-registered' | 'canceled';
      playerName: string | null;
      playDate: string;
      roster: string[];
    }
  | {
      status: 'paused';
      playDate: string;
      roster: string[];
    };

/** 本人用 LINE 帳號（self），代報用名字（proxy） */
export abstract class AttendanceRegistrar {
  abstract findPlayerName(
    groupId: string,
    lineUserId: string,
  ): Promise<string | null>;

  abstract registerSelf(p: {
    groupId: string;
    lineUserId: string;
    displayName: string;
    now: Date;
  }): Promise<RegistrationOutcome>;

  abstract registerProxy(p: {
    groupId: string;
    name: string;
    now: Date;
  }): Promise<RegistrationOutcome>;

  abstract cancelSelf(p: {
    groupId: string;
    lineUserId: string;
    now: Date;
  }): Promise<CancellationOutcome>;

  abstract cancelProxy(p: {
    groupId: string;
    name: string;
    now: Date;
  }): Promise<CancellationOutcome>;
}

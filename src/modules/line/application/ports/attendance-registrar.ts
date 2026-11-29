/** 名單上的一個人；`walkIn` 是臨打（這週有季租、但他不是季租成員） */
export interface RosterEntry {
  name: string;
  walkIn: boolean;
}

export type RegistrationOutcome =
  | {
      status: 'registered' | 'already-registered';
      playerName: string;
      position: number;
      playDate: string;
      roster: RosterEntry[];
      /** 這週請假的季租成員的名字 */
      absentees: string[];
    }
  | {
      status: 'paused';
      playDate: string;
      roster: [];
    };

export type CancellationOutcome =
  | {
      status: 'not-registered' | 'canceled';
      playerName: string | null;
      playDate: string;
      roster: RosterEntry[];
      /** 這週請假的季租成員的名字 */
      absentees: string[];
    }
  | {
      status: 'paused';
      playDate: string;
      roster: [];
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

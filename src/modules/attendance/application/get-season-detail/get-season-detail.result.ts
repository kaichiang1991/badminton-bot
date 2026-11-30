export type GetSeasonDetailResult =
  | {
      status: 'found';
      startDate: string;
      lastDate: string;
      pausedWeeks: string[];
      remainCount: number;
      members: string[];
    }
  | { status: 'no-season' };

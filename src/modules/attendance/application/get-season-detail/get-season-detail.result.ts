export type GetSeasonDetailResult =
  | {
      status: 'found';
      startDate: string;
      lastDate: string;
      pausedDates: string[];
      remainingCount: number;
      members: string[];
    }
  | { status: 'no-season' };

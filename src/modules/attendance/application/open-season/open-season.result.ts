export type OpenSeasonResult =
  | {
      success: true;
      firstDate: string;
    }
  | {
      success: false;
      reason: string;
    };

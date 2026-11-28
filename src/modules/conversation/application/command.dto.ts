export type CommandDto =
  | { type: 'register'; name?: string }
  | { type: 'cancel'; name?: string }
  | { type: 'ping' }
  | { type: 'open-season'; startDate: string; count: number }
  | { type: 'invalid-usage'; command: 'season' };

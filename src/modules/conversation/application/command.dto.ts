export type CommandDto =
  | { type: 'register'; name?: string }
  | { type: 'cancel'; name?: string }
  | { type: 'ping' }
  | { type: 'open-season'; startDate: string; count: number }
  | { type: 'add-season-members'; mentionedUserIds: string[] }
  | { type: 'invalid-usage'; command: 'season' | 'add-season-members' };

export type CommandDto =
  | { type: 'register'; name?: string }
  | { type: 'cancel'; name?: string }
  | { type: 'ping' }
  | { type: 'open-season'; startDate: string; count: number }
  | { type: 'add-season-members'; mentionedUserIds: string[] }
  | { type: 'pause'; date?: string }
  | { type: 'resume'; date?: string }
  | { type: 'show-season' }
  | {
      type: 'invalid-usage';
      command: 'season' | 'add' | 'pause' | 'resume' | 'detail';
    };

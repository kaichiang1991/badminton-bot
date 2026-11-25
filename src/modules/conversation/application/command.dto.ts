export type CommandDto =
  | { type: 'register'; guestName?: string }
  | { type: 'cancel'; guestName?: string }
  | { type: 'ping' };

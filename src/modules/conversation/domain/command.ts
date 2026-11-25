export type Command =
  | { type: 'register'; guestName?: string }
  | { type: 'cancel'; guestName?: string }
  | { type: 'ping' };

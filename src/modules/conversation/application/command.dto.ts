export type CommandDto =
  | { type: 'register'; name?: string }
  | { type: 'cancel'; name?: string }
  | { type: 'ping' };

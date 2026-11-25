export type Command =
  { type: 'register'; guest?: string } | { type: 'cancel'; guest?: string };

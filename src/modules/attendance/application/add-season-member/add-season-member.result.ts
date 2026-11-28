export type AddSeasonMemberResult =
  | { status: 'added'; added: string[]; alreadyMembers: string[] }
  | { status: 'no-season' };

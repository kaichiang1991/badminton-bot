export type AddSeasonMembersResult =
  | { status: 'added'; added: string[]; alreadyMembers: string[] }
  | { status: 'no-season' };

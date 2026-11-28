export class AddSeasonMemberInput {
  constructor(
    readonly groupId: string,
    readonly members: Array<{
      lineUserId: string;
      displayName: string;
    }>,
    readonly now: Date,
  ) {}

  static of(
    groupId: string,
    members: Array<{ lineUserId: string; displayName: string }>,
    now: Date,
  ) {
    return new AddSeasonMemberInput(groupId, members, now);
  }
}

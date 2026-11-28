export class AddSeasonMembersInput {
  private constructor(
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
    return new AddSeasonMembersInput(groupId, members, now);
  }
}

export class FindMemberInput {
  private constructor(
    readonly groupId: string,
    readonly lineUserId: string,
  ) {}

  static of(p: { groupId: string; lineUserId: string }) {
    return new FindMemberInput(p.groupId, p.lineUserId);
  }
}

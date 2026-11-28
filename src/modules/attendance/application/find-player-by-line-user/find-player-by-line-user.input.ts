export class FindPlayerByLineUserInput {
  private constructor(
    readonly groupId: string,
    readonly lineUserId: string,
  ) {}

  static of(p: { groupId: string; lineUserId: string }) {
    return new FindPlayerByLineUserInput(p.groupId, p.lineUserId);
  }
}

export class GetSeasonDetailInput {
  private constructor(readonly groupId: string) {}

  static of(groupId: string) {
    return new GetSeasonDetailInput(groupId);
  }
}

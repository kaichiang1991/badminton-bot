export class GetSeasonDetailInput {
  private constructor(
    readonly groupId: string,
    readonly now: Date,
  ) {}

  static of(groupId: string, now: Date) {
    return new GetSeasonDetailInput(groupId, now);
  }
}

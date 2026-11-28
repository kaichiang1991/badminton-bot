export class OpenSeasonInput {
  private constructor(
    readonly groupId: string,
    readonly startDate: string,
    readonly count: number,
  ) {}

  static of(groupId: string, startDate: string, count: number) {
    return new OpenSeasonInput(groupId, startDate, count);
  }
}

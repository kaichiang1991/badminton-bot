export class OpenSeasonInput {
  private constructor(
    readonly restartDate: string,
    readonly count: number,
  ) {}

  static of(startDate: string, count: number) {
    return new OpenSeasonInput(startDate, count);
  }
}

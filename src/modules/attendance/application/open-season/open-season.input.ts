export class OpenSeasonInput {
  private constructor(
    readonly groupId: string,
    readonly startDate: string,
    readonly count: number,
    readonly now: Date,
  ) {}

  static of(p: {
    groupId: string;
    startDate: string;
    count: number;
    now: Date;
  }) {
    return new OpenSeasonInput(p.groupId, p.startDate, p.count, p.now);
  }
}

import { SeasonRepository } from '../domain/ports/season.repository.js';
import { Season } from '../domain/season.js';
import { WeekOf } from '../domain/week-of.js';

export class InMemorySeasonRepository extends SeasonRepository {
  private constructor(private seasons: Season[]) {
    super();
  }

  static empty(): InMemorySeasonRepository {
    return new InMemorySeasonRepository([]);
  }

  static with(...seasons: Season[]): InMemorySeasonRepository {
    return new InMemorySeasonRepository(seasons);
  }

  async findCurrent(
    groupId: string,
    currentWeek: WeekOf,
  ): Promise<Season | null> {
    return (
      this.seasons.find(
        (season) =>
          season.groupId === groupId && !season.lastWeek.isBefore(currentWeek),
      ) ?? null
    );
  }

  async save(season: Season): Promise<void> {
    const index = this.seasons.findIndex((s) => s.id.equals(season.id));
    if (index === -1) this.seasons.push(season);
    else this.seasons[index] = season;
  }
}

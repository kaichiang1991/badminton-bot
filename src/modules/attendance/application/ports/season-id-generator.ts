import { SeasonId } from '../../domain/season-id.js';

export abstract class SeasonIdGenerator {
  abstract next(): SeasonId;
}

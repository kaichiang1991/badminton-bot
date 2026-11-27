import { SeasonIdGenerator } from '../application/ports/season-id-generator.js';
import { SeasonId } from '../domain/season-id.js';
import { randomUUID } from 'node:crypto';

export class UuidSeasonIdGenerator implements SeasonIdGenerator {
  next(): SeasonId {
    return SeasonId.of(randomUUID());
  }
}

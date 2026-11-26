import { PlayerIdGenerator } from '../application/ports/player-id-generator.js';
import { PlayerId } from '../domain/player-id.js';
import { randomUUID } from 'node:crypto';

export class UuidPlayerIdGenerator implements PlayerIdGenerator {
  next(): PlayerId {
    return PlayerId.of(randomUUID());
  }
}

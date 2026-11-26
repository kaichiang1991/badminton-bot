import { PlayerId } from '../../domain/player-id.js';

export abstract class PlayerIdGenerator {
  abstract next(): PlayerId;
}

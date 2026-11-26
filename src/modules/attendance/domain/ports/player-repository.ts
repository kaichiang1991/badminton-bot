import { Player } from '../player.js';

export abstract class PlayerRepository {
  abstract findByGroupAndLineUserId(
    groupId: string,
    lineUserId: string,
  ): Promise<Player | null>;
}

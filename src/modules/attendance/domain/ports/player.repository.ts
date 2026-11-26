import { Player } from '../player.js';

export abstract class PlayerRepository {
  abstract findByGroupAndLineUserId(
    groupId: string,
    lineUserId: string,
  ): Promise<Player | null>;

  abstract findGuestByName(
    groupId: string,
    name: string,
  ): Promise<Player | null>;

  abstract save(player: Player): Promise<void>;
}

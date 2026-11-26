import { Player } from '../player.js';
import { PlayerId } from '../player-id.js';

export abstract class PlayerRepository {
  abstract findByGroupAndLineUserId(
    groupId: string,
    lineUserId: string,
  ): Promise<Player | null>;

  abstract findGuestByName(
    groupId: string,
    name: string,
  ): Promise<Player | null>;

  abstract findAllByIds(ids: PlayerId[]): Promise<Player[]>;

  abstract save(player: Player): Promise<void>;
}

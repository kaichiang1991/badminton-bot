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

  /** 找不到的 id 直接略過；回傳順序不保證和 `ids` 相同。 */
  abstract findAllByIds(ids: PlayerId[]): Promise<Player[]>;

  abstract save(player: Player): Promise<void>;
}

import { PlayerId } from './player-id.js';
import { Player } from './player.js';

export interface PlayerRepository {
  findById(id: PlayerId): Promise<Player | null>;
  findByLineUserId(groupId: string, lineUserId: string): Promise<Player | null>;
  /** 找同群組、同名、沒綁 LINE 的 Guest。 */
  findGuestByName(groupId: string, displayName: string): Promise<Player | null>;
  findByIds(ids: PlayerId[]): Promise<Player[]>;
  save(player: Player): Promise<void>;
}

export const PLAYER_REPOSITORY = Symbol('PLAYER_REPOSITORY');

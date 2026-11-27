import { PlayerRepository } from '../domain/ports/player.repository.js';
import { Player } from '../domain/player.js';
import { PlayerId } from '../domain/player-id.js';

export class InMemoryPlayerRepository extends PlayerRepository {
  private constructor(private players: Player[]) {
    super();
  }

  static empty(): InMemoryPlayerRepository {
    return new InMemoryPlayerRepository([]);
  }

  static with(...players: Player[]): InMemoryPlayerRepository {
    return new InMemoryPlayerRepository(players);
  }

  async findByGroupAndLineUserId(
    groupId: string,
    lineUserId: string,
  ): Promise<Player | null> {
    return (
      this.players.find(
        (player) =>
          player.groupId === groupId && player.lineUserId === lineUserId,
      ) ?? null
    );
  }

  async findUnlinkedByName(
    groupId: string,
    name: string,
  ): Promise<Player | null> {
    return (
      this.players.find(
        (player) =>
          player.groupId === groupId &&
          player.displayName === name &&
          !player.lineUserId,
      ) ?? null
    );
  }

  async findAllByIds(ids: PlayerId[]): Promise<Player[]> {
    // PlayerId 是值物件，要用 equals 比，不能用 includes（比的是參考）
    return this.players.filter((player) =>
      ids.some((id) => id.equals(player.id)),
    );
  }

  async save(player: Player): Promise<void> {
    const index = this.players.findIndex((p) => p.id.equals(player.id));
    if (index === -1) this.players.push(player);
    else this.players[index] = player;
  }
}

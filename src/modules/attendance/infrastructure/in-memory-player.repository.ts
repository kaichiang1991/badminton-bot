import { PlayerRepository } from '../domain/ports/player.repository.js';
import { Player } from '../domain/player.js';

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

  async findGuestByName(groupId: string, name: string): Promise<Player | null> {
    return (
      this.players.find(
        (player) =>
          player.groupId === groupId &&
          player.displayName === name &&
          !player.lineUserId,
      ) ?? null
    );
  }

  async findAllByIds(ids: Player['id'][]): Promise<Player[]> {
    return this.players.filter((player) => ids.includes(player.id));
  }

  async save(player: Player): Promise<void> {
    const index = this.players.findIndex((p) => p.id.equals(player.id));
    if (index === -1) this.players.push(player);
    else this.players[index] = player;
  }
}

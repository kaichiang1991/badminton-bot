import { Injectable } from '@nestjs/common';
import { PlayerId } from '../domain/player-id.js';
import { Player } from '../domain/player.js';
import { PlayerRepository } from '../domain/player.repository.js';

/** 開發和測試用。正式環境換成 Postgres 實作。 */
@Injectable()
export class InMemoryPlayerRepository implements PlayerRepository {
  private readonly store = new Map<string, Player>();

  async findById(id: PlayerId): Promise<Player | null> {
    return this.store.get(id.value) ?? null;
  }

  async findByLineUserId(
    groupId: string,
    lineUserId: string,
  ): Promise<Player | null> {
    return (
      this.all().find(
        (p) => p.groupId === groupId && p.lineUserId === lineUserId,
      ) ?? null
    );
  }

  async findGuestByName(
    groupId: string,
    displayName: string,
  ): Promise<Player | null> {
    const name = displayName.trim();
    return (
      this.all().find(
        (p) =>
          p.groupId === groupId && p.type === 'guest' && p.displayName === name,
      ) ?? null
    );
  }

  async findByIds(ids: PlayerId[]): Promise<Player[]> {
    return ids
      .map((id) => this.store.get(id.value))
      .filter((p): p is Player => p !== undefined);
  }

  async save(player: Player): Promise<void> {
    this.store.set(player.id.value, player);
  }

  private all(): Player[] {
    return [...this.store.values()];
  }
}

import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../shared/infrastructure/prisma/prisma.service.js';
import { PlayerRepository } from '../domain/ports/player.repository.js';
import { Player } from '../domain/player.js';
import { PlayerId } from '../domain/player-id.js';

/** `players` 的一列。只列出還原聚合需要的欄位（created_at 是 DB 的稽核欄位，不讀）。 */
type PlayerRow = {
  id: string;
  groupId: string;
  displayName: string;
  lineUserId: string | null;
};

/**
 * PlayerRepository 的 Postgres 實作。
 *
 * 這一層只做兩件事：把查詢條件翻成 SQL（經 Prisma），以及資料列 ↔ `Player` 聚合的轉換。
 * 業務規則（誰算同一個人、能不能改綁）都在 domain，這裡不判斷。
 */
@Injectable()
export class PrismaPlayerRepository extends PlayerRepository {
  constructor(private readonly prisma: PrismaService) {
    super();
  }

  async findByGroupAndLineUserId(
    groupId: string,
    lineUserId: string,
  ): Promise<Player | null> {
    // (group_id, line_user_id) 有 unique index，所以最多一筆
    const row = await this.prisma.player.findUnique({
      where: { groupId_lineUserId: { groupId, lineUserId } },
    });
    return row ? toPlayer(row) : null;
  }

  async findUnlinkedByName(
    groupId: string,
    name: string,
  ): Promise<Player | null> {
    // partial unique index players_unlinked_name_key 保證沒綁 LINE 的同名球員最多一筆
    const row = await this.prisma.player.findFirst({
      where: { groupId, displayName: name, lineUserId: null },
    });
    return row ? toPlayer(row) : null;
  }

  async findAllByIds(ids: PlayerId[]): Promise<Player[]> {
    if (ids.length === 0) return [];
    const rows = await this.prisma.player.findMany({
      where: { id: { in: ids.map((id) => id.value) } },
    });
    return rows.map(toPlayer);
  }

  async save(player: Player): Promise<void> {
    // 新的 Player 就 insert，已存在就 update（聚合不知道自己是不是新的，所以用 upsert）。
    // groupId 建立後不會變，update 只寫會變的欄位。
    await this.prisma.player.upsert({
      where: { id: player.id.value },
      create: {
        id: player.id.value,
        groupId: player.groupId,
        displayName: player.displayName,
        lineUserId: player.lineUserId,
      },
      update: {
        displayName: player.displayName,
        lineUserId: player.lineUserId,
      },
    });
  }
}

/** 資料列 → 聚合。用 `restore`，不會記錄領域事件。 */
function toPlayer(row: PlayerRow): Player {
  return Player.restore({
    id: PlayerId.of(row.id),
    groupId: row.groupId,
    displayName: row.displayName,
    lineUserId: row.lineUserId,
  });
}

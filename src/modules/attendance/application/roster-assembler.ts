import { Injectable } from '@nestjs/common';
import { PlayerId } from '../domain/player-id.js';
import { PlayerRepository } from '../domain/ports/player.repository.js';
import { Session } from '../domain/session.js';
import { RosterDto } from './roster.dto.js';

/**
 * 名單的顯示順序：季租成員在前、臨打在後，兩群各自依報名時間。
 * 這週不是季的打球週（`seasonMemberIds` 是 `null`）時就是報名時間順序。
 */
export const rosterOrder = (
  session: Session,
  seasonMemberIds: PlayerId[] | null,
): PlayerId[] => {
  const registeredIds = session.roster.map((a) => a.id);
  if (seasonMemberIds === null) return registeredIds;

  const isMember = (id: PlayerId) =>
    seasonMemberIds.some((memberId) => memberId.equals(id));
  return [
    ...registeredIds.filter(isMember),
    ...registeredIds.filter((id) => !isMember(id)),
  ];
};

/**
 * 把 Session（誰報名）、季租成員（誰是季租）、Player（名字）組成給人看的名單。
 * 讀取用，不改任何聚合；register / cancel 共用。
 */
@Injectable()
export class RosterAssembler {
  constructor(private readonly playerRepository: PlayerRepository) {}

  /**
   * @param seasonMemberIds 這週的季租成員；`null` 代表這週不是季的打球週
   * （不標臨打、沒有請假的人）
   */
  async assemble(
    session: Session,
    seasonMemberIds: PlayerId[] | null,
  ): Promise<RosterDto> {
    const registeredIds = rosterOrder(session, seasonMemberIds);
    const absentIds = (seasonMemberIds ?? []).filter(
      (id) => !registeredIds.some((registered) => registered.equals(id)),
    );

    const players = await this.playerRepository.findAllByIds([
      ...registeredIds,
      ...absentIds,
    ]);
    // findAllByIds 不保證順序，所以用 id 查名字，順序由呼叫端的陣列決定
    const nameOf = (id: PlayerId): string => {
      const found = players.find((p) => p.id.equals(id));
      if (!found) {
        // session / season 有這個人卻沒有 Player，代表資料壞了，不要回一行空白
        throw new Error(`Player not found: ${id.value}`);
      }
      return found.displayName;
    };

    return {
      // 名單順序以 rosterOrder 為準（季租在前，各自依報名時間）
      roster: registeredIds.map((id) => ({
        name: nameOf(id),
        walkIn:
          seasonMemberIds !== null &&
          !seasonMemberIds.some((memberId) => memberId.equals(id)),
      })),
      absentees: absentIds.map(nameOf),
    };
  }
}

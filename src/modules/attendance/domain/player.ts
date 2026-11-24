import { AggregateRoot } from '../../../shared/domain/index.js';
import { PlayerId } from './player-id.js';
import { PlayerCreated, PlayerLinkedToLine } from './player.events.js';

/** member：有 LINE 帳號的群組成員；guest：不在群組、由別人代報的人。 */
export type PlayerType = 'member' | 'guest';

const MAX_NAME_LENGTH = 50;

/**
 * 聚合根：一個打球的人，範圍限定在一個群組內。
 * 生命週期比場次長（跨很多週），所以和 Session 是不同的聚合，Session 只用 PlayerId 引用它。
 * type 由「有沒有 lineUserId」推導，不另外存，避免兩個欄位不一致。
 */
export class Player extends AggregateRoot<PlayerId> {
  private constructor(
    id: PlayerId,
    readonly groupId: string,
    private _displayName: string,
    private _lineUserId: string | null,
  ) {
    super(id);
  }

  /** 群組成員第一次報名時建立（名字來自 LINE profile）。 */
  static createMember(
    props: { groupId: string; lineUserId: string; displayName: string },
    id = PlayerId.generate(),
  ): Player {
    const player = new Player(
      id,
      requiredGroupId(props.groupId),
      normalizeName(props.displayName),
      requiredLineUserId(props.lineUserId),
    );
    player.record(new PlayerCreated(id.value, player.groupId, 'member'));
    return player;
  }

  /** 被代報的人（例如「+1 小明」）。同群組同名視為同一人，由 application 層先查再建。 */
  static createGuest(
    props: { groupId: string; displayName: string },
    id = PlayerId.generate(),
  ): Player {
    const player = new Player(
      id,
      requiredGroupId(props.groupId),
      normalizeName(props.displayName),
      null,
    );
    player.record(new PlayerCreated(id.value, player.groupId, 'guest'));
    return player;
  }

  /** 從資料庫還原，不產生事件。 */
  static restore(props: {
    id: PlayerId;
    groupId: string;
    displayName: string;
    lineUserId: string | null;
  }): Player {
    return new Player(
      props.id,
      props.groupId,
      props.displayName,
      props.lineUserId,
    );
  }

  get displayName(): string {
    return this._displayName;
  }

  get lineUserId(): string | null {
    return this._lineUserId;
  }

  get type(): PlayerType {
    return this._lineUserId ? 'member' : 'guest';
  }

  rename(displayName: string): void {
    this._displayName = normalizeName(displayName);
  }

  /** Guest 後來加入群組：綁上 LINE 帳號，之前的出席紀錄沿用。 */
  linkLineAccount(lineUserId: string): void {
    const id = requiredLineUserId(lineUserId);
    if (this._lineUserId === id) return;
    if (this._lineUserId) throw new Error('這個球員已經綁定其他 LINE 帳號');
    this._lineUserId = id;
    this.record(new PlayerLinkedToLine(this.id.value, id));
  }
}

function normalizeName(name: string): string {
  const trimmed = name?.trim().replace(/\s+/g, ' ');
  if (!trimmed) throw new Error('球員名字不可為空');
  if (trimmed.length > MAX_NAME_LENGTH) {
    throw new Error(`球員名字不可超過 ${MAX_NAME_LENGTH} 字`);
  }
  return trimmed;
}

function requiredGroupId(groupId: string): string {
  const trimmed = groupId?.trim();
  if (!trimmed) throw new Error('groupId 不可為空');
  return trimmed;
}

function requiredLineUserId(lineUserId: string): string {
  const trimmed = lineUserId?.trim();
  if (!trimmed) throw new Error('lineUserId 不可為空');
  return trimmed;
}

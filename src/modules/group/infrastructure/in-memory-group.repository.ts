import { Injectable } from '@nestjs/common';
import { GroupId } from '../domain/group-id.js';
import { Group } from '../domain/group.js';
import { GroupRepository } from '../domain/group.repository.js';

/**
 * 開發和測試用的記憶體實作。Cloud Run 縮到 0 時資料會消失，
 * 正式環境要換成 Postgres 實作（只改 group.module.ts 的綁定）。
 */
@Injectable()
export class InMemoryGroupRepository implements GroupRepository {
  private readonly store = new Map<string, Group>();

  async findById(id: GroupId): Promise<Group | null> {
    return this.store.get(id.value) ?? null;
  }

  async findAllActive(): Promise<Group[]> {
    return [...this.store.values()].filter((g) => g.isActive);
  }

  async save(group: Group): Promise<void> {
    this.store.set(group.id.value, group);
  }
}

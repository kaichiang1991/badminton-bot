import { Group } from './group.js';
import { GroupId } from './group-id.js';

/**
 * Repository 介面（port）定義在 domain 層，實作（adapter）放在 infrastructure 層。
 * domain 和 application 只依賴這個介面，不知道背後是記憶體還是 Postgres。
 */
export interface GroupRepository {
  findById(id: GroupId): Promise<Group | null>;
  findAllActive(): Promise<Group[]>;
  save(group: Group): Promise<void>;
}

/** Nest DI token：interface 在執行期不存在，所以用 Symbol 注入。 */
export const GROUP_REPOSITORY = Symbol('GROUP_REPOSITORY');

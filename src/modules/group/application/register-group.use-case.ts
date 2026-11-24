import { Inject, Injectable } from '@nestjs/common';
import { GroupId } from '../domain/group-id.js';
import { Group } from '../domain/group.js';
import {
  GROUP_REPOSITORY,
  type GroupRepository,
} from '../domain/group.repository.js';

/** Use case：bot 被加入群組（LINE join event）。 */
@Injectable()
export class RegisterGroupUseCase {
  constructor(
    @Inject(GROUP_REPOSITORY) private readonly groups: GroupRepository,
  ) {}

  async execute(input: { groupId: string }): Promise<void> {
    const id = GroupId.of(input.groupId);
    const existing = await this.groups.findById(id);

    const group = existing ?? Group.join(id);
    if (existing) existing.rejoin();

    await this.groups.save(group);
    // TODO: 之後在這裡發佈 group.pullEvents()
  }
}

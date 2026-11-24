import { Inject, Injectable } from '@nestjs/common';
import { GroupId } from '../domain/group-id.js';
import {
  GROUP_REPOSITORY,
  type GroupRepository,
} from '../domain/group.repository.js';

/** Use case：bot 離開群組（LINE leave event）。 */
@Injectable()
export class LeaveGroupUseCase {
  constructor(
    @Inject(GROUP_REPOSITORY) private readonly groups: GroupRepository,
  ) {}

  async execute(input: { groupId: string }): Promise<void> {
    const group = await this.groups.findById(GroupId.of(input.groupId));
    if (!group) return; // 沒記錄過的群組，直接忽略

    group.leave();
    await this.groups.save(group);
  }
}

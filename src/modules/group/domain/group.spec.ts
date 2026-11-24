import { GroupId } from './group-id.js';
import { Group } from './group.js';
import { BotJoinedGroup, BotLeftGroup } from './group.events.js';

describe('Group', () => {
  const id = GroupId.of('C1234567890');

  it('join 會建立 active 群組並記錄 BotJoinedGroup', () => {
    const group = Group.join(id);
    expect(group.isActive).toBe(true);
    expect(group.pullEvents()).toEqual([expect.any(BotJoinedGroup)]);
  });

  it('leave 會變成 left 並記錄 BotLeftGroup，重複 leave 不再記錄', () => {
    const group = Group.join(id);
    group.pullEvents();
    group.leave();
    group.leave();
    expect(group.status).toBe('left');
    expect(group.pullEvents()).toEqual([expect.any(BotLeftGroup)]);
  });

  it('GroupId 不可為空', () => {
    expect(() => GroupId.of('  ')).toThrow();
  });
});

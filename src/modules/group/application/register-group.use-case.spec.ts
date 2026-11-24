import { GroupId } from '../domain/group-id.js';
import { InMemoryGroupRepository } from '../infrastructure/in-memory-group.repository.js';
import { LeaveGroupUseCase } from './leave-group.use-case.js';
import { RegisterGroupUseCase } from './register-group.use-case.js';

describe('RegisterGroupUseCase / LeaveGroupUseCase', () => {
  let repo: InMemoryGroupRepository;
  let register: RegisterGroupUseCase;
  let leave: LeaveGroupUseCase;

  beforeEach(() => {
    repo = new InMemoryGroupRepository();
    register = new RegisterGroupUseCase(repo);
    leave = new LeaveGroupUseCase(repo);
  });

  it('加入後能在 active 清單找到', async () => {
    await register.execute({ groupId: 'C1' });
    expect((await repo.findAllActive()).map((g) => g.id.value)).toEqual(['C1']);
  });

  it('離開後不在 active 清單，再加入又回來', async () => {
    await register.execute({ groupId: 'C1' });
    await leave.execute({ groupId: 'C1' });
    expect(await repo.findAllActive()).toHaveLength(0);

    await register.execute({ groupId: 'C1' });
    expect((await repo.findById(GroupId.of('C1')))?.isActive).toBe(true);
  });
});

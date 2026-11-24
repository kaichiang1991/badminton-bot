import { PlayerCreated, PlayerLinkedToLine } from './player.events.js';
import { Player } from './player.js';

describe('Player', () => {
  it('member 有 LINE 帳號，guest 沒有', () => {
    const member = Player.createMember({
      groupId: 'C1',
      lineUserId: 'U1',
      displayName: '阿凱',
    });
    const guest = Player.createGuest({ groupId: 'C1', displayName: ' 小明 ' });

    expect(member.type).toBe('member');
    expect(guest.type).toBe('guest');
    expect(guest.displayName).toBe('小明');
    expect(guest.pullEvents()).toEqual([expect.any(PlayerCreated)]);
  });

  it('guest 綁定 LINE 後變成 member，重複綁同帳號不再產生事件', () => {
    const guest = Player.createGuest({ groupId: 'C1', displayName: '小明' });
    guest.pullEvents();

    guest.linkLineAccount('U2');
    guest.linkLineAccount('U2');
    expect(guest.type).toBe('member');
    expect(guest.pullEvents()).toEqual([expect.any(PlayerLinkedToLine)]);
  });

  it('不能改綁到另一個 LINE 帳號', () => {
    const member = Player.createMember({
      groupId: 'C1',
      lineUserId: 'U1',
      displayName: '阿凱',
    });
    expect(() => member.linkLineAccount('U9')).toThrow();
  });

  it('名字不可為空', () => {
    expect(() =>
      Player.createGuest({ groupId: 'C1', displayName: '  ' }),
    ).toThrow();
  });
});

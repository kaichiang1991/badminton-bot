import {
  AlreadyRegisteredError,
  NotRegisteredError,
} from './attendance.errors.js';
import { PlayerId } from './player-id.js';
import { PlayerCancelled, PlayerRegistered } from './session.events.js';
import { Session } from './session.js';
import { WeekOf } from './week-of.js';

describe('Session', () => {
  const week = WeekOf.of(2026, 48);
  const alice = PlayerId.of('alice');
  const bob = PlayerId.of('bob');
  const t = (minute: number) => new Date(Date.UTC(2026, 10, 24, 12, minute));

  it('以 groupId + 週識別', () => {
    const session = Session.open('C1', week);
    expect(session.id.value).toBe('C1:2026-W48');
    expect(session.week.equals(week)).toBe(true);
  });

  it('報名後出現在名單並記錄 PlayerRegistered（含代報者）', () => {
    const session = Session.open('C1', week);
    session.register(alice, alice, t(0));
    session.register(bob, alice, t(1));

    expect(session.roster().map((p) => p.value)).toEqual(['alice', 'bob']);
    const events = session.pullEvents();
    expect(events).toEqual([
      expect.any(PlayerRegistered),
      expect.any(PlayerRegistered),
    ]);
    expect((events[1] as PlayerRegistered).registeredBy).toBe('alice');
  });

  it('不能重複報名', () => {
    const session = Session.open('C1', week);
    session.register(alice);
    expect(() => session.register(alice)).toThrow(AlreadyRegisteredError);
  });

  it('只能取消已報名的人', () => {
    const session = Session.open('C1', week);
    expect(() => session.cancel(alice)).toThrow(NotRegisteredError);

    session.register(alice);
    session.cancel(alice);
    expect(() => session.cancel(alice)).toThrow(NotRegisteredError);
  });

  it('取消後從名單消失；再報名會排到最後', () => {
    const session = Session.open('C1', week);
    session.register(alice, alice, t(0));
    session.register(bob, bob, t(1));
    session.cancel(alice);
    expect(session.roster().map((p) => p.value)).toEqual(['bob']);

    session.register(alice, alice, t(2));
    expect(session.roster().map((p) => p.value)).toEqual(['bob', 'alice']);
    expect(
      session.pullEvents().filter((e) => e instanceof PlayerCancelled),
    ).toHaveLength(1);
  });
});

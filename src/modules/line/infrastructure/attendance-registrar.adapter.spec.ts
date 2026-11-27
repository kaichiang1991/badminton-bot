import { FindMemberUseCase } from '../../attendance/application/find-member.use-case.js';
import { PlayerIdGenerator } from '../../attendance/application/ports/player-id-generator.js';
import { RegisterAttendanceUseCase } from '../../attendance/application/register-attendance.use-case.js';
import { PlayerId } from '../../attendance/domain/player-id.js';
import { InMemoryPlayerRepository } from '../../attendance/infrastructure/in-memory-player.repository.js';
import { InMemorySessionRepository } from '../../attendance/infrastructure/in-memory-session.repository.js';
import { AttendanceRegistrarAdapter } from './attendance-registrar.adapter.js';
import { CancelAttendanceUseCase } from '../../attendance/application/cancel-attendance.use-case.js';

const NOW = new Date('2026-11-25T04:00:00Z'); // 台北週三 12:00

class FixedPlayerIdGenerator extends PlayerIdGenerator {
  private seq = 0;
  next() {
    return PlayerId.of(`P${++this.seq}`);
  }
}

/**
 * 用真的 attendance use case + in-memory repository，
 * 驗證 adapter 把 line 的參數正確轉成 attendance 的 input，結果也正確帶回來。
 */
describe('AttendanceRegistrarAdapter', () => {
  let adapter: AttendanceRegistrarAdapter;

  beforeEach(() => {
    const players = InMemoryPlayerRepository.empty();
    adapter = new AttendanceRegistrarAdapter(
      new FindMemberUseCase(players),
      new RegisterAttendanceUseCase(
        InMemorySessionRepository.empty(),
        players,
        new FixedPlayerIdGenerator(),
      ),
      new CancelAttendanceUseCase(InMemorySessionRepository.empty(), players),
    );
  });

  const self = (lineUserId: string, displayName: string) =>
    adapter.registerSelf({
      groupId: 'C123',
      lineUserId,
      displayName,
      now: NOW,
    });

  describe('findMemberName', () => {
    it('returns null when the member does not exist', async () => {
      await expect(adapter.findMemberName('C123', 'U1')).resolves.toBeNull();
    });

    it('returns the stored name once the member has registered', async () => {
      await self('U1', '小明');

      await expect(adapter.findMemberName('C123', 'U1')).resolves.toBe('小明');
    });

    it('does not find a member of another group', async () => {
      await self('U1', '小明');

      await expect(adapter.findMemberName('C999', 'U1')).resolves.toBeNull();
    });
  });

  describe('registerSelf', () => {
    it('registers the member and returns the outcome', async () => {
      await expect(self('U1', '小明')).resolves.toEqual({
        status: 'registered',
        playerName: '小明',
        position: 1,
        playDate: '2026-11-25',
        roster: ['小明'],
      });
    });

    it('reports already-registered on the second +1', async () => {
      await self('U1', '小明');

      await expect(self('U1', '小明')).resolves.toEqual({
        status: 'already-registered',
        playerName: '小明',
        position: 1,
        playDate: '2026-11-25',
        roster: ['小明'],
      });
    });
  });

  describe('registerGuest', () => {
    it('registers the guest after existing attendees', async () => {
      await self('U1', '小明');

      await expect(
        adapter.registerGuest({ groupId: 'C123', guestName: '阿華', now: NOW }),
      ).resolves.toEqual({
        status: 'registered',
        playerName: '阿華',
        position: 2,
        playDate: '2026-11-25',
        roster: ['小明', '阿華'],
      });
    });

    it('does not treat the guest as a member', async () => {
      await adapter.registerGuest({
        groupId: 'C123',
        guestName: '阿華',
        now: NOW,
      });

      await expect(adapter.findMemberName('C123', '阿華')).resolves.toBeNull();
    });
  });
});

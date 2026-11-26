import { RegisterAttendanceInput } from './register-attendance.input.js';
import { SessionRepository } from '../domain/ports/session.repository.js';
import { UseCase } from '../../../shared/application/index.js';
import { InMemorySessionRepository } from '../infrastructure/in-memory-session.repository.js';
import { PlayerRepository } from '../domain/ports/player.repository.js';
import { InMemoryPlayerRepository } from '../infrastructure/in-memory-player.repository.js';
import { PlayerIdGenerator } from './ports/player-id-generator.js';
import { PlayerId } from '../domain/player-id.js';
import { Player } from '../domain/player.js';

class RegisterAttendanceUseCase implements UseCase<
  RegisterAttendanceInput,
  any
> {
  constructor(
    private readonly sessionRepository: SessionRepository,
    private readonly playerRepository: PlayerRepository,
    private readonly playerIdGenerator: PlayerIdGenerator,
  ) {}

  async execute(input: RegisterAttendanceInput) {
    let existing: Player | null = null;
    let player: Player;
    if (input.kind === 'self') {
      existing = await this.playerRepository.findByGroupAndLineUserId(
        input.groupId,
        input.lineUserId!,
      );
      player =
        existing ??
        Player.createMember({
          id: this.playerIdGenerator.next(),
          groupId: input.groupId,
          displayName: input.name,
          lineUserId: input.lineUserId!,
          now: input.now,
        });

      !existing && (await this.playerRepository.save(player));
    }
    //   todo: guest
  }
}

const NOW = new Date('2026-11-25T04:00:00Z');
const input = (kind: RegisterAttendanceInput['kind']) =>
  kind === 'self'
    ? RegisterAttendanceInput.self({
        groupId: 'G1',
        lineUserId: 'L1',
        displayName: 'MemberName',
        now: NOW,
      })
    : RegisterAttendanceInput.guest({
        groupId: 'G1',
        guestName: 'Guest',
        now: NOW,
      });

class FixedPlayerIdGenerator extends PlayerIdGenerator {
  private seq = 0;
  next() {
    return PlayerId.of(`P${++this.seq}`);
  }
}

describe('RegisterAttendanceUseCase', () => {
  describe('session', () => {});

  describe('Self Registration', () => {
    it('creates a member when player does not exist', async () => {
      const playerRepository = InMemoryPlayerRepository.empty();
      const useCase = new RegisterAttendanceUseCase(
        InMemorySessionRepository.empty(),
        playerRepository,
        new FixedPlayerIdGenerator(),
      );

      await useCase.execute(input('self'));

      expect(
        await playerRepository.findByGroupAndLineUserId('G1', 'L1'),
      ).toMatchObject({
        id: PlayerId.of('P1'),
        groupId: 'G1',
        displayName: 'MemberName',
        lineUserId: 'L1',
      });
    });

    it('reuses the existing member when player already exists', async () => {
      const existingPlayer = Player.restore({
        id: PlayerId.of('P1'),
        groupId: 'G1',
        displayName: 'MemberName',
        lineUserId: 'L1',
      });
      const playerRepository = InMemoryPlayerRepository.with(existingPlayer);
      const save = vi.spyOn(playerRepository, 'save');
      const playerIdGenerator = new FixedPlayerIdGenerator();
      const next = vi.spyOn(playerIdGenerator, 'next');

      const useCase = new RegisterAttendanceUseCase(
        InMemorySessionRepository.empty(),
        playerRepository,
        playerIdGenerator,
      );

      await useCase.execute(input('self'));

      expect(next).not.toHaveBeenCalled();
      expect(save).not.toHaveBeenCalled();
    });
  });

  // todo
  it.todo('register guest');
});

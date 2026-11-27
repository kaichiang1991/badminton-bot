import {
  AlreadySeasonMemberError,
  CannotPauseError,
  CannotResumeError,
} from './season-errors.js';

describe('Season errors', () => {
  it('AlreadySeasonMemberError carries playerId and is an Error', () => {
    const error = new AlreadySeasonMemberError('P1');
    expect(error).toBeInstanceOf(Error);
    expect(error.name).toBe('AlreadySeasonMemberError');
    expect(error.playerId).toBe('P1');
    expect(error.message).toBe('Player P1 is already a season member');
  });

  it.each(['not-a-play-week', 'already-paused', 'already-played'] as const)(
    'CannotPauseError carries week and reason %s',
    (reason) => {
      const error = new CannotPauseError('2026-W49', reason);
      expect(error).toBeInstanceOf(Error);
      expect(error.name).toBe('CannotPauseError');
      expect(error.week).toBe('2026-W49');
      expect(error.reason).toBe(reason);
      expect(error.message).toBe(`Cannot pause week 2026-W49: ${reason}`);
    },
  );

  it.each(['not-paused', 'already-played'] as const)(
    'CannotResumeError carries week and reason %s',
    (reason) => {
      const error = new CannotResumeError('2026-W49', reason);
      expect(error).toBeInstanceOf(Error);
      expect(error.name).toBe('CannotResumeError');
      expect(error.week).toBe('2026-W49');
      expect(error.reason).toBe(reason);
      expect(error.message).toBe(`Cannot resume week 2026-W49: ${reason}`);
    },
  );
});

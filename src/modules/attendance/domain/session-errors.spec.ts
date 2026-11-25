import { AlreadyRegisteredError, NotRegisteredError } from './session-errors.js';

describe('Session errors', () => {
  it('AlreadyRegisteredError carries playerId and is an Error', () => {
    const error = new AlreadyRegisteredError('P1');
    expect(error).toBeInstanceOf(Error);
    expect(error.name).toBe('AlreadyRegisteredError');
    expect(error.playerId).toBe('P1');
    expect(error.message).toBe('Player P1 is already registered');
  });

  it('NotRegisteredError carries playerId and is an Error', () => {
    const error = new NotRegisteredError('P1');
    expect(error).toBeInstanceOf(Error);
    expect(error.name).toBe('NotRegisteredError');
    expect(error.playerId).toBe('P1');
    expect(error.message).toBe('Player P1 is not registered');
  });
});

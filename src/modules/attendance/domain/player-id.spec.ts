import { PlayerId } from './player-id.js';

describe('PlayerId', () => {
  it('wraps the given value', () => {
    const id = PlayerId.of('P1');
    expect(id.value).toBe('P1');
    expect(id.toString()).toBe('P1');
  });

  it.each(['', '   '])('rejects blank value %j', (value) => {
    expect(() => PlayerId.of(value)).toThrow('PlayerId cannot be empty');
  });

  it('is equal when the value is the same', () => {
    expect(PlayerId.of('P1').equals(PlayerId.of('P1'))).toBe(true);
  });

  it('is not equal for a different value', () => {
    expect(PlayerId.of('P1').equals(PlayerId.of('P2'))).toBe(false);
  });
});

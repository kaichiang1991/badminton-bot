import { SeasonId } from './season-id.js';

describe('SeasonId', () => {
  it('wraps the given value', () => {
    const id = SeasonId.of('S1');
    expect(id.value).toBe('S1');
    expect(id.toString()).toBe('S1');
  });

  it.each(['', '   '])('rejects blank value %j', (value) => {
    expect(() => SeasonId.of(value)).toThrow('SeasonId cannot be empty');
  });

  it('is equal when the value is the same', () => {
    expect(SeasonId.of('S1').equals(SeasonId.of('S1'))).toBe(true);
  });

  it('is not equal for a different value', () => {
    expect(SeasonId.of('S1').equals(SeasonId.of('S2'))).toBe(false);
  });
});

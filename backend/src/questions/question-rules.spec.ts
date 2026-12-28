import { areDistinct } from './question-rules';

describe('areDistinct', () => {
  it('accepts different options', () => {
    expect(areDistinct(['a', 'A', 'b', 'c'])).toBe(true);
  });

  it('rejects a repeated option', () => {
    expect(areDistinct(['a', 'b', 'a', 'c'])).toBe(false);
  });
});

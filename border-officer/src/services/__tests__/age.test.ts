import { ageGroupOf, isPossibleBirthYear } from '../age';

describe('age', () => {
  it('counts as a child everybody who could still be fifteen', () => {
    // Born in 2020: fifteen until the birthday in 2036. Born in 2019: sixteen for sure.
    expect(ageGroupOf(2020, 2036)).toBe('child');
    expect(ageGroupOf(2019, 2036)).toBe('adult');
    expect(ageGroupOf(2036, 2036)).toBe('child');
    expect(ageGroupOf(1950, 2036)).toBe('adult');
  });

  it('refuses years in which no player can be born', () => {
    expect([2037, 9999, 1900, 0, 1999.5].map((year) => isPossibleBirthYear(year, 2036))).toEqual([false, false, false, false, false]);
    expect([2036, 1990, 1916].map((year) => isPossibleBirthYear(year, 2036))).toEqual([true, true, true]);
  });
});

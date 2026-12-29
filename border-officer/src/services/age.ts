/** Decides one thing only: whether ads may ever be prepared for this player. */
export type AgeGroup = 'child' | 'adult';

/** The highest age at which a country of the European Union treats online consent as a child's: 15. */
const ADULT_FROM = 16;
const OLDEST = 120;

export function isPossibleBirthYear(birthYear: number, currentYear: number): boolean {
  return Number.isInteger(birthYear) && birthYear <= currentYear && birthYear >= currentYear - OLDEST;
}

/** Somebody who may not have had their birthday yet this year counts as the younger age. */
export function ageGroupOf(birthYear: number, currentYear: number): AgeGroup {
  return currentYear - birthYear - 1 >= ADULT_FROM ? 'adult' : 'child';
}

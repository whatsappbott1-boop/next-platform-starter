import type { ContentPack, DifficultyDef, EconomyDef, UpgradeDef } from '@/engine';

export const economy: EconomyDef = {
  casesPerShift: 8,
  startMoney: 0,
  startReputation: 60,
  maxReputation: 100,
  minShiftReputation: 45,
  correct: { money: 30, reputation: 3 },
  veteran: { fromDay: 8, reputation: 2 },
  trust: { from: 90, rate: 0.2 },
  wrong: {
    accusedInnocent: { money: -25, reputation: -20 },
    missed: { money: -20, reputation: -18 },
    wrongSanction: { money: -10, reputation: -13 },
  },
  speed: { bonus: 15, fullUntilMs: 20_000, zeroAtMs: 40_000 },
  // 2 credits for the third in a row, 10 from the seventh on.
  streak: { from: 3, step: 2, max: 10 },
  offers: { firstDay: 3, secondChancesPerShift: 1, hintsPerCase: 1 },
};

/** The people are the same on every level. Only what a mistake costs is different. Texts: `difficulty.<id>`. */
export const difficulties: readonly DifficultyDef[] = [
  { id: 'gentle', penalty: 0.5, pay: 0.9, time: 1.6, hintsPerShift: 3 },
  { id: 'normal', penalty: 1, pay: 1, time: 1, hintsPerShift: 2 },
  { id: 'strict', penalty: 1.4, pay: 1.25, time: 0.8, hintsPerShift: 1 },
];

/** One shift a day, the same for everybody, with the rules of the first eight days. */
export const daily: ContentPack['daily'] = { day: 8, guilty: [3, 6], itemCount: [4, 5], comboChance: 0.3, pay: 20 };

/**
 * Upgrades save time. They never reveal anything a player without them could not find out,
 * so every case stays solvable with starting equipment.
 */
export const upgrades: readonly UpgradeDef[] = [
  {
    id: 'xray',
    levels: [
      { cost: 250, effect: { flags: ['color'] } },
      { cost: 500, effect: { flags: ['color', 'names'] } },
      { cost: 900, effect: { flags: ['color', 'names', 'tags'] } },
    ],
  },
  {
    id: 'scanner',
    levels: [
      { cost: 200, effect: { checks: ['expired_passport'] } },
      { cost: 450, effect: { checks: ['expired_passport', 'name_mismatch'] } },
      { cost: 800, effect: { checks: ['expired_passport', 'name_mismatch', 'forged_seal'] } },
    ],
  },
  {
    id: 'dog',
    levels: [
      { cost: 300, effect: { charges: 2, detects: ['prohibited', 'food', 'medicine', 'living'] } },
      { cost: 550, effect: { charges: 4, detects: ['prohibited', 'food', 'medicine', 'living'] } },
      { cost: 950, effect: { charges: 8, detects: ['prohibited', 'food', 'medicine', 'living'] } },
    ],
  },
];

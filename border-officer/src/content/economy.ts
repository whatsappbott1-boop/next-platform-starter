import type { EconomyDef, UpgradeDef } from '@/engine';

export const economy: EconomyDef = {
  casesPerShift: 8,
  startMoney: 0,
  startReputation: 60,
  maxReputation: 100,
  minShiftReputation: 50,
  correct: { money: 30, reputation: 3 },
  wrong: {
    accusedInnocent: { money: -25, reputation: -20 },
    missed: { money: -20, reputation: -16 },
    wrongSanction: { money: -10, reputation: -10 },
  },
  speed: { bonus: 15, fullUntilMs: 20_000, zeroAtMs: 40_000 },
  offers: { firstDay: 3, secondChancesPerShift: 1, hintsPerCase: 1 },
};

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

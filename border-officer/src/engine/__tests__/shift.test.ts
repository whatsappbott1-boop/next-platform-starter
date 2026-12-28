import { pack } from '@/content';

import {
  buyUpgrade,
  canDoubleEarnings,
  canTakeHint,
  canTakeSecondChance,
  chargesLeft,
  currentCase,
  detectItems,
  doubleEarnings,
  hintRule,
  isCareerComplete,
  newCareer,
  reduceShift,
  runChecks,
  settleShift,
  speedBonus,
  startShift,
  summarize,
  upgradeEffect,
  type Career,
  type ShiftState,
} from '..';

const { economy } = pack;
const careerOn = (day: number, change: Partial<Career> = {}): Career => ({ ...newCareer(pack, 7), day, ...change });
const right = (shift: ShiftState) => currentCase(shift).truth.decision;
const wrong = (shift: ShiftState) => (right(shift) === 'pass' ? 'fine' : 'pass');
const decide = (shift: ShiftState, decision: string, elapsedMs = 30_000) => reduceShift(pack, shift, { type: 'decide', decision, elapsedMs });
const next = (shift: ShiftState) => reduceShift(pack, shift, { type: 'next' });

function playAll(shift: ShiftState, choose: (shift: ShiftState) => string): ShiftState {
  let state = shift;
  while (state.phase !== 'finished') state = next(decide(state, choose(state)));
  return state;
}

describe('a shift', () => {
  it('has eight people and rewards a perfect day', () => {
    const shift = startShift(pack, careerOn(1));
    expect(shift.cases).toHaveLength(8);
    const done = playAll(shift, right);
    expect(summarize(done)).toMatchObject({ correct: 8, total: 8, failed: false });
    const career = settleShift(pack, careerOn(1), done);
    expect(career.day).toBe(2);
    expect(career.money).toBe(8 * (economy.correct.money + speedBonus(pack, 30_000)));
    expect(career.reputation).toBe(economy.startReputation + 8 * economy.correct.reputation);
  });

  it('is the same for the same career and differs between days and attempts', () => {
    const names = (career: Career) => startShift(pack, career).cases.map((person) => person.name).join();
    expect(names(careerOn(4))).toBe(names(careerOn(4)));
    expect(names(careerOn(4))).not.toBe(names(careerOn(5)));
    expect(names(careerOn(4))).not.toBe(names(careerOn(4, { attempt: 1 })));
  });

  it('takes money and reputation for wrong decisions', () => {
    for (const day of [2, 5, 9, 15]) {
      let shift = startShift(pack, careerOn(day));
      const verdict = decide(shift, wrong(shift)).verdicts[0];
      expect(verdict?.correct).toBe(false);
      expect(verdict?.money).toBeLessThan(0);
      expect(verdict?.reputation).toBeLessThan(0);
      expect(verdict?.speedBonus).toBe(0);
      shift = decide(shift, wrong(shift));
      expect(decide(shift, 'pass')).toBe(shift);
    }
  });

  it('ends early when the reputation is gone, pays nothing and starts the day again', () => {
    const career = careerOn(2, { money: 500 });
    const done = playAll(startShift(pack, career), wrong);
    expect(done.failed).toBe(true);
    expect(done.reputation).toBe(0);
    expect(done.verdicts.length).toBeLessThan(8);
    const after = settleShift(pack, career, done);
    expect(after).toMatchObject({ day: 2, attempt: 1, money: 500, reputation: economy.minShiftReputation });
    expect(startShift(pack, after).reputation).toBe(economy.minShiftReputation);
  });

  it('cannot be paid out twice or before its end', () => {
    const career = careerOn(1);
    const running = startShift(pack, career);
    expect(settleShift(pack, career, running)).toBe(career);
    const done = playAll(running, right);
    const paid = settleShift(pack, career, done);
    expect(settleShift(pack, paid, done)).toBe(paid);
  });

  it('gives a speed bonus that fades, and none without the timer', () => {
    expect([0, 20_000, 30_000, 40_000, 900_000].map((ms) => speedBonus(pack, ms))).toEqual([15, 15, 8, 0, 0]);
    const shift = startShift(pack, careerOn(1));
    const relaxed = reduceShift(pack, shift, { type: 'decide', decision: right(shift), elapsedMs: 1, timed: false });
    expect(relaxed.verdicts[0]).toMatchObject({ correct: true, speedBonus: 0 });
  });

  it('completes the career after the last written day', () => {
    expect(isCareerComplete(pack, careerOn(15))).toBe(false);
    expect(isCareerComplete(pack, careerOn(16))).toBe(true);
    expect(startShift(pack, careerOn(40)).cases).toHaveLength(8);
  });
});

describe('optional offers', () => {
  it('do not exist on the first two days', () => {
    for (const day of [1, 2]) {
      const shift = startShift(pack, careerOn(day));
      const missed = decide(shift, wrong(shift));
      expect(canTakeHint(pack, shift)).toBe(false);
      expect(canTakeSecondChance(pack, missed)).toBe(false);
      expect(reduceShift(pack, missed, { type: 'secondChance' })).toBe(missed);
      expect(canDoubleEarnings(pack, summarize(playAll(shift, right)))).toBe(false);
    }
  });

  it('allow one second chance per shift, without a speed bonus', () => {
    let shift = startShift(pack, careerOn(3));
    const before = shift.reputation;
    shift = reduceShift(pack, decide(shift, wrong(shift)), { type: 'secondChance' });
    expect(shift).toMatchObject({ phase: 'inspecting', index: 0, reputation: before, verdicts: [] });
    shift = decide(shift, right(shift), 1_000);
    expect(shift.verdicts[0]).toMatchObject({ correct: true, speedBonus: 0 });
    shift = next(shift);
    shift = decide(shift, wrong(shift));
    expect(canTakeSecondChance(pack, shift)).toBe(false);
  });

  it('can save a shift whose reputation has just run out', () => {
    let shift = startShift(pack, careerOn(3));
    while (shift.reputation > 0) {
      if (shift.phase === 'verdict') shift = next(shift);
      shift = decide(shift, wrong(shift));
    }
    expect(canTakeSecondChance(pack, shift)).toBe(true);
    const saved = reduceShift(pack, shift, { type: 'secondChance' });
    expect(saved.phase).toBe('inspecting');
    expect(saved.reputation).toBeGreaterThan(0);
  });

  it('allow one hint per person and point at the decisive rule', () => {
    let shift = startShift(pack, careerOn(6));
    while (right(shift) === 'pass') shift = next(decide(shift, 'pass'));
    expect(canTakeHint(pack, shift)).toBe(true);
    shift = reduceShift(pack, shift, { type: 'hint' });
    expect(canTakeHint(pack, shift)).toBe(false);
    const rule = hintRule(pack, currentCase(shift));
    expect(pack.rules.find((entry) => entry.id === rule)?.decision).toBe(right(shift));
  });

  it('double the pay exactly once', () => {
    const career = settleShift(pack, careerOn(3), playAll(startShift(pack, careerOn(3)), right));
    const doubled = doubleEarnings(pack, career);
    expect(doubled.money).toBe(career.money * 2);
    expect(doubleEarnings(pack, doubled)).toBe(doubled);
  });
});

describe('upgrades', () => {
  it('cost money, go up level by level and stop at the top', () => {
    let career = careerOn(1, { money: 249 });
    expect(buyUpgrade(pack, career, 'xray')).toBe(career);
    career = { ...career, money: 1650 };
    for (const [level, money] of [[1, 1400], [2, 900], [3, 0]] as const) {
      career = buyUpgrade(pack, career, 'xray');
      expect(career).toMatchObject({ money, upgrades: { xray: level } });
    }
    expect(buyUpgrade(pack, { ...career, money: 9999 }, 'xray')).toEqual({ ...career, money: 9999 });
  });

  it('let the scanner check only what it can and what is in force', () => {
    const career = careerOn(7, { upgrades: { scanner: 3 } });
    const effect = upgradeEffect(pack, career, 'scanner');
    const { cases } = startShift(pack, career);
    for (const person of cases) {
      const checks = runChecks(pack, person.evidence, 7, effect);
      expect(checks.map((check) => check.ruleId)).toEqual(['expired_passport', 'name_mismatch', 'forged_seal']);
      for (const { ruleId, passed } of checks) expect(passed).toBe(!person.truth.brokenRules.includes(ruleId));
    }
    expect(runChecks(pack, (cases[0] as (typeof cases)[0]).evidence, 2, effect)).toHaveLength(1);
  });

  it('let the dog find every hidden item, with a limited number of sniffs', () => {
    const effect = upgradeEffect(pack, careerOn(13, { upgrades: { dog: 1 } }), 'dog');
    let shift = startShift(pack, careerOn(13));
    for (const person of shift.cases) {
      const found = detectItems(pack, person.evidence, effect);
      for (const { itemId, hidden } of person.evidence.items) if (hidden) expect(found).toContain(itemId);
    }
    expect(chargesLeft(shift, effect)).toBe(2);
    shift = reduceShift(pack, shift, { type: 'charge' });
    expect(chargesLeft(shift, effect)).toBe(1);
    expect(reduceShift(pack, shift, { type: 'charge' })).toBe(shift);
    expect(upgradeEffect(pack, careerOn(1), 'dog').charges).toBeUndefined();
  });
});

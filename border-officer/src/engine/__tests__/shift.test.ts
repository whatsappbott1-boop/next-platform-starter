import { pack } from '@/content';

import {
  buyDecoration,
  buyUpgrade,
  canDoubleEarnings,
  canTakeHint,
  canTakeSecondChance,
  chargesLeft,
  currentCase,
  detectItems,
  difficultyOf,
  doubleEarnings,
  hintFor,
  isCareerComplete,
  newCareer,
  reduceShift,
  runChecks,
  settleShift,
  speedBonus,
  startDaily,
  startShift,
  storySolved,
  streakBonus,
  streakOf,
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
    expect(summarize(pack, done)).toMatchObject({ correct: 8, total: 8, failed: false });
    const career = settleShift(pack, careerOn(1), done);
    expect(career.day).toBe(2);
    const streaks = [0, 0, 2, 4, 6, 8, 10, 10].reduce((sum, bonus) => sum + bonus);
    expect(career.money).toBe(8 * (economy.correct.money + speedBonus(pack, shift, 30_000)) + streaks);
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
    const shift = startShift(pack, careerOn(1));
    expect([0, 20_000, 30_000, 40_000, 900_000].map((ms) => speedBonus(pack, shift, ms))).toEqual([15, 15, 8, 0, 0]);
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
      expect(canDoubleEarnings(pack, summarize(pack, playAll(shift, right)))).toBe(false);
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

  it('allow one hint per person and two per shift', () => {
    let shift = startShift(pack, careerOn(6));
    for (let taken = 0; taken < difficultyOf(pack, 'normal').hintsPerShift; taken++) {
      expect(canTakeHint(pack, shift)).toBe(true);
      shift = reduceShift(pack, shift, { type: 'hint' });
      expect(canTakeHint(pack, shift)).toBe(false);
      expect(reduceShift(pack, shift, { type: 'hint' })).toBe(shift);
      shift = next(decide(shift, right(shift)));
    }
    expect(canTakeHint(pack, shift)).toBe(false);
    expect(reduceShift(pack, shift, { type: 'hint' })).toBe(shift);
  });

  it('never lie in a hint and never give the answer away', () => {
    const stations: Record<string, readonly string[]> = { docs: ['docs'], bag: ['bag'], talk: ['talk'] };
    for (let day = economy.offers.firstDay; day <= 27; day++) {
      for (const person of startShift(pack, careerOn(day)).cases) {
        const { clear, ruledOut } = hintFor(pack, person);
        expect(ruledOut).not.toBe(person.truth.decision);
        // Ruling out "let them in" would say that something is wrong, which is half the answer.
        expect(ruledOut).not.toBe('pass');
        if (clear !== null) expect(Object.keys(stations)).toContain(clear);
      }
    }
  });

  it('double the pay exactly once', () => {
    const career = settleShift(pack, careerOn(3), playAll(startShift(pack, careerOn(3)), right));
    const doubled = doubleEarnings(pack, career);
    expect(doubled.money).toBe(career.money * 2);
    expect(doubleEarnings(pack, doubled)).toBe(doubled);
  });
});

describe('right decisions in a row', () => {
  const streaks = (shift: ShiftState) => shift.verdicts.map(({ streak }) => streak);

  it('pay more and more, up to a limit, and start again after a mistake', () => {
    const shift = playAll(startShift(pack, careerOn(6)), (state) => (state.index === 4 ? wrong(state) : right(state)));
    expect(streaks(shift)).toEqual([1, 2, 3, 4, 0, 1, 2, 3]);
    expect(shift.verdicts.map(({ streakBonus }) => streakBonus)).toEqual([0, 0, 2, 4, 0, 0, 0, 2]);
    expect(summarize(pack, shift)).toMatchObject({ streakBonus: 8, streak: 3 });
    const { from, step, max } = economy.streak;
    for (let count = 0; count < 60; count += 1) expect(streakBonus(pack, count)).toBe(Math.min(max, Math.max(0, (count - from + 1) * step)));
  });

  it('go on in the next shift', () => {
    const career = settleShift(pack, careerOn(1), playAll(startShift(pack, careerOn(1)), right));
    expect(career.streak).toBe(8);
    const shift = startShift(pack, career);
    expect(streakOf(shift)).toBe(8);
    expect(decide(shift, right(shift)).verdicts[0]).toMatchObject({ streak: 9, streakBonus: economy.streak.max });
    expect(decide(shift, wrong(shift)).verdicts[0]).toMatchObject({ streak: 0, streakBonus: 0 });
  });

  it('survive a mistake that was taken back', () => {
    const shift = startShift(pack, careerOn(6, { streak: 5 }));
    const retried = reduceShift(pack, decide(shift, wrong(shift)), { type: 'secondChance' });
    expect(streakOf(retried)).toBe(5);
    expect(decide(retried, right(retried)).verdicts[0]?.streak).toBe(6);
  });

  it('are worth nothing in the daily shift, which pays the same to everybody', () => {
    const daily = playAll(startDaily(pack, '2026-03-04'), right);
    expect(daily.verdicts.every(({ streakBonus }) => streakBonus === 0)).toBe(true);
  });
});

describe('reputation as currency', () => {
  it('adds a share of the pay for a trusted officer, and nothing below', () => {
    const { from, rate } = economy.trust;
    const trusted = playAll(startShift(pack, careerOn(6, { reputation: 100 })), right);
    const summary = summarize(pack, trusted);
    const pay = trusted.verdicts.reduce((sum, verdict) => sum + verdict.money, 0);
    expect(summary.trustBonus).toBe(Math.round(pay * rate));
    expect(summary.earnings).toBe(pay + summary.speedBonus + summary.trustBonus + summary.streakBonus);
    const known = playAll(startShift(pack, careerOn(10, { reputation: from - 1 - 8 * economy.veteran.reputation })), right);
    expect(known.reputation).toBeLessThan(from);
    expect(summarize(pack, known).trustBonus).toBe(0);
  });

  it('comes in smaller steps for a veteran', () => {
    const gain = (day: number) => {
      const shift = startShift(pack, careerOn(day));
      return decide(shift, right(shift)).reputation - shift.reputation;
    };
    expect(gain(economy.veteran.fromDay - 1)).toBe(economy.correct.reputation);
    expect(gain(economy.veteran.fromDay)).toBe(economy.veteran.reputation);
  });
});

describe('the summary', () => {
  it('names everybody who was misjudged and why', () => {
    const start = startShift(pack, careerOn(9, { reputation: 100 }));
    let shift = start;
    let number = 0;
    while (shift.phase !== 'finished') shift = next(decide(shift, number++ < 2 ? wrong(shift) : right(shift)));
    const { mistakes, correct } = summarize(pack, shift);
    expect(correct).toBe(6);
    expect(mistakes).toHaveLength(2);
    mistakes.forEach((mistake, index) => {
      const person = start.cases[index] as (typeof start.cases)[0];
      expect(mistake).toMatchObject({ name: person.name, correctDecision: person.truth.decision, decision: person.truth.decision === 'pass' ? 'fine' : 'pass' });
      const rule = pack.rules.find(({ id }) => id === mistake.ruleId);
      expect(rule?.decision ?? 'pass').toBe(person.truth.decision);
    });
  });
});

describe('the office', () => {
  it('sells every decoration once, and only for enough money', () => {
    const [cheap] = pack.decorations;
    if (!cheap) throw new Error('No decorations');
    const poor = careerOn(5, { money: cheap.cost - 1 });
    expect(buyDecoration(pack, poor, cheap.id)).toBe(poor);
    const owner = buyDecoration(pack, careerOn(5, { money: cheap.cost * 3 }), cheap.id);
    expect(owner).toMatchObject({ money: cheap.cost * 2, decorations: [cheap.id] });
    expect(buyDecoration(pack, owner, cheap.id)).toBe(owner);
    expect(buyDecoration(pack, owner, 'throne')).toBe(owner);
  });

  it('gets a souvenir on the first visit of a special traveler or on the second', () => {
    expect(storySolved(pack, careerOn(20), 'granny')).toBe(false);
    expect(storySolved(pack, careerOn(20, { stories: { granny: false } }), 'granny')).toBe(false);
    expect(storySolved(pack, careerOn(20, { stories: { granny: true } }), 'granny')).toBe(true);
    expect(storySolved(pack, careerOn(20, { stories: { granny: false, granny_again: true } }), 'granny')).toBe(true);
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
    const career = careerOn(13, { upgrades: { scanner: 3 } });
    const effect = upgradeEffect(pack, career, 'scanner');
    const { cases } = startShift(pack, career);
    for (const person of cases) {
      const checks = runChecks(pack, person, effect);
      const able = ['expired_passport', 'name_mismatch', 'forged_seal'].filter((ruleId) => person.rules.includes(ruleId));
      expect(checks.map((check) => check.ruleId)).toEqual(able);
      for (const { ruleId, passed } of checks) expect(passed).toBe(!person.truth.brokenRules.includes(ruleId));
    }
    const early = startShift(pack, { ...career, day: 2 }).cases[0] as (typeof cases)[0];
    expect(runChecks(pack, early, effect)).toHaveLength(1);
  });

  it('let the dog find every hidden item, with a limited number of sniffs', () => {
    const effect = upgradeEffect(pack, careerOn(13, { upgrades: { dog: 1 } }), 'dog');
    let shift = startShift(pack, careerOn(13));
    for (const person of shift.cases) {
      const found = detectItems(pack, person, effect);
      for (const { itemId, hidden } of person.evidence.items) if (hidden) expect(found).toContain(itemId);
    }
    expect(chargesLeft(shift, effect)).toBe(2);
    shift = reduceShift(pack, shift, { type: 'charge' });
    expect(chargesLeft(shift, effect)).toBe(1);
    expect(reduceShift(pack, shift, { type: 'charge' })).toBe(shift);
    expect(upgradeEffect(pack, careerOn(1), 'dog').charges).toBeUndefined();
  });
});

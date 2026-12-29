import { pack } from '@/content';
import { ambitions } from '@/content/ambitions';
import { endingOf } from '@/content/stories';

import {
  achieved,
  buildShiftCases,
  canPress,
  canTakeHint,
  canTakeSecondChance,
  casesOf,
  countersOf,
  currentCase,
  difficultyOf,
  goalOf,
  goalProgress,
  newCareer,
  newProfile,
  paintOffice,
  pressReply,
  recordShift,
  reduceShift,
  settleShift,
  startDaily,
  startShift,
  summarize,
  turnWeek,
  type Career,
  type GameCase,
  type Profile,
  type ShiftState,
} from '..';

const careerOn = (day: number, change: Partial<Career> = {}): Career => ({ ...newCareer(pack, 7), day, ...change });
const right = (shift: ShiftState) => currentCase(shift).truth.decision;
const wrong = (shift: ShiftState) => (right(shift) === 'pass' ? 'fine' : 'pass');
const decide = (shift: ShiftState, decision: string, elapsedMs = 30_000) => reduceShift(pack, shift, { type: 'decide', decision, elapsedMs });
const next = (shift: ShiftState) => reduceShift(pack, shift, { type: 'next' });
const press = (shift: ShiftState, question: string) => reduceShift(pack, shift, { type: 'press', question });
const finish = (shift: ShiftState, choose = right) => {
  let state = shift;
  while (state.phase !== 'finished') state = next(decide(state, choose(state)));
  return state;
};
const crowd = (days: readonly number[], seeds: number) =>
  days.flatMap((day) => Array.from({ length: seeds }, (_, seed) => buildShiftCases(pack, day, seed * 31 + day)).flat());
/** A shift with this person at the desk. */
const at = (shift: ShiftState, index: number): ShiftState => ({ ...shift, index });

describe('are you sure?', () => {
  const people = crowd([5, 7, 10, 14, 17], 40);
  const askable = (person: GameCase) => Object.keys(pack.tells.lies).filter((question) => question in person.answers);

  it('catches exactly the lies that the evidence proves', () => {
    let caught = 0;
    for (const person of people) {
      const lies = askable(person).filter((question) => pressReply(pack, person, question).caught);
      caught += lies.length;
      // Everybody who is caught has broken a rule, so an offended innocent is never judged by it.
      if (lies.length > 0) expect(person.truth.brokenRules.length).toBeGreaterThan(0);
    }
    expect(caught).toBeGreaterThan(100);
  });

  it('is one bet per person: it pays or it costs, and it never ends a shift', () => {
    const shift = startShift(pack, careerOn(7));
    const liar = shift.cases.findIndex((person) => pressReply(pack, person, 'contents').caught);
    const honest = shift.cases.findIndex((person) => !pressReply(pack, person, 'contents').caught);
    const won = press(at(shift, liar), 'contents');
    expect(won.presses).toMatchObject([{ caught: true, money: pack.pressing.caught.money }]);
    expect(won.reputation).toBe(shift.reputation + pack.pressing.caught.reputation);
    expect(canPress(pack, won, 'stay')).toBe(false);
    expect(press(won, 'stay')).toBe(won);
    const lost = press(at(shift, honest), 'contents');
    expect(lost.reputation).toBe(shift.reputation + pack.pressing.offended.reputation);
    expect(press({ ...at(shift, honest), reputation: 2 }, 'contents').reputation).toBe(1);
  });

  it('does not exist before its day, for the mood, or in the daily shift', () => {
    expect(canPress(pack, startShift(pack, careerOn(4)), 'stay')).toBe(false);
    expect(canPress(pack, startShift(pack, careerOn(5)), 'stay')).toBe(true);
    expect(canPress(pack, startShift(pack, careerOn(5)), pack.mood.question)).toBe(false);
    expect(canPress(pack, startDaily(pack, '2026-12-29'), 'stay')).toBe(false);
  });

  it('is remembered when a decision is taken back', () => {
    let shift = startShift(pack, careerOn(7));
    shift = press(shift, 'origin');
    const before = shift.reputation;
    const again = reduceShift(pack, decide(shift, wrong(shift)), { type: 'secondChance' });
    expect(again.reputation).toBe(before);
    expect(again.presses).toHaveLength(1);
  });
});

describe('two people at the desk', () => {
  const people = crowd([10, 12, 14, 15, 18, 21], 60).filter(({ storyId }) => storyId === null);
  const pairs = people.filter(({ companion }) => companion !== null);

  it('come from day ten, bring a second passport and can be asked too', () => {
    expect(crowd([1, 5, 9], 30).some(({ companion }) => companion !== null)).toBe(false);
    expect(pairs.length / people.length).toBeGreaterThan(0.1);
    expect(pairs.length / people.length).toBeLessThan(0.35);
    for (const { evidence, answers, companion } of pairs) {
      expect(evidence.documents['companion']?.['name']).toBe(companion?.name);
      expect(answers).toHaveProperty('companion');
    }
    for (const { evidence, answers } of people.filter(({ companion }) => companion === null)) {
      expect(evidence.documents).not.toHaveProperty('companion');
      expect(answers).not.toHaveProperty('companion');
    }
  });

  it('are sometimes innocent and sometimes not', () => {
    const guilty = pairs.filter(({ truth }) => truth.brokenRules.length > 0).length / pairs.length;
    expect(guilty).toBeGreaterThan(0.4);
    expect(guilty).toBeLessThan(0.85);
  });
});

describe('events', () => {
  const shifts = [8, 9, 10, 14, 15, 17, 20].flatMap((day) => Array.from({ length: 60 }, (_, seed) => buildShiftCases(pack, day, seed + day * 1000)));
  const touched = shifts.flat().filter(({ event }) => event !== null);

  it('happen now and then, at most one in a shift, and never to the first person', () => {
    const share = shifts.filter((cases) => cases.some(({ event }) => event !== null)).length / shifts.length;
    expect(share).toBeGreaterThan(0.3);
    expect(share).toBeLessThan(0.6);
    for (const cases of shifts) {
      expect(new Set(cases.flatMap(({ event }) => (event ? [event] : []))).size).toBeLessThanOrEqual(1);
      expect(cases[0]?.event).toBeNull();
    }
    expect(new Set(touched.map(({ event }) => event))).toEqual(new Set(pack.events.list.map(({ id }) => id)));
  });

  it('take evidence away together with every rule that needs it', () => {
    for (const { event, evidence, rules, truth } of touched) {
      const { hides, suspends } = pack.events.list.find(({ id }) => id === event) ?? { hides: {}, suspends: [] };
      if (hides.bag) expect(evidence.items).toEqual([]);
      if (hides.document) expect(evidence.documents).not.toHaveProperty(hides.document);
      for (const rule of suspends) {
        expect(rules).not.toContain(rule);
        expect(truth.brokenRules).not.toContain(rule);
      }
    }
  });

  it('raise the stakes or the speed bonus while they last', () => {
    const find = (id: string) => {
      for (let seed = 1; seed < 400; seed++) {
        const shift = startShift(pack, { ...careerOn(14), seed });
        const index = shift.cases.findIndex(({ event }) => event === id);
        if (index >= 0) return at(shift, index);
      }
      throw new Error(`No ${id}`);
    };
    const rush = find('rush');
    expect(decide(rush, right(rush), 0).verdicts[0]?.speedBonus).toBe(pack.economy.speed.bonus * 2);
    const visitors = find('visitors');
    expect(decide(visitors, right(visitors)).verdicts[0]?.reputation).toBe(pack.economy.veteran.reputation * 2);
  });
});

describe('the chief', () => {
  const withOrder = (day: number) => {
    const shift = startShift(pack, careerOn(day));
    const index = shift.cases.findIndex(({ order }) => order !== null);
    return index < 0 ? null : at(shift, index);
  };

  it('wants something almost every time he is due, and is right as often as the list says', () => {
    for (const { day, wants, right: agrees } of pack.orders.list) {
      let found = 0;
      for (let seed = 0; seed < 40; seed++) {
        const person = buildShiftCases(pack, day, seed).find(({ order }) => order !== null);
        if (!person) continue;
        found += 1;
        expect(person.order?.wants).toBe(wants);
        expect(person.truth.decision === wants).toBe(agrees);
      }
      expect(found).toBeGreaterThanOrEqual(34);
    }
  });

  it('pays for obedience with money and takes reputation for it', () => {
    const shift = withOrder(16);
    if (!shift) throw new Error('No order');
    const obeyed = decide(shift, 'pass').verdicts[0];
    expect(obeyed).toMatchObject({ correct: false, order: 'obeyed', ...pack.orders.obeyed });
    const refused = decide(shift, right(shift)).verdicts[0];
    expect(refused).toMatchObject({ correct: true, order: 'refused', money: pack.economy.correct.money + pack.orders.refused.money });
  });

  it('is remembered in the career and decides how the finale ends', () => {
    const career = careerOn(16, { reputation: 100 });
    const obedient = finish(startShift(pack, career), (shift) => (currentCase(shift).order ? 'pass' : right(shift)));
    expect(settleShift(pack, career, obedient).orders).toEqual({ golf: 'obeyed' });
    expect(endingOf({ stories: { courier: true }, orders: { golf: 'refused' } })).toBe('best');
    expect(endingOf({ stories: { courier: true }, orders: { golf: 'obeyed' } })).toBe('good');
    expect(endingOf({ stories: { courier: false }, orders: {} })).toBe('bad');
  });
});

describe('the finale', () => {
  it('brings back all five friends and one guest of the chief', () => {
    const { cases } = startShift(pack, careerOn(30));
    expect(cases.flatMap(({ storyId }) => (storyId ? [storyId] : []))).toEqual([
      'granny_finale', 'diva_finale', 'magician_finale', 'inspector_finale', 'shadow_finale', 'courier',
    ]);
    expect(cases.at(-1)).toMatchObject({ order: { id: 'guest', wants: 'pass' }, truth: { decision: 'detain' } });
  });
});

describe('the daily shift', () => {
  it('is the same for everybody on one date and different on the next', () => {
    const names = (shift: ShiftState) => shift.cases.map(({ name }) => name).join();
    expect(names(startDaily(pack, '2027-01-01'))).toBe(names(startDaily(pack, '2027-01-01')));
    expect(names(startDaily(pack, '2027-01-01'))).not.toBe(names(startDaily(pack, '2027-01-02')));
  });

  it('has only known rules, no story people, no events, no orders', () => {
    const known = pack.days.slice(0, pack.daily.day).flatMap(({ newRule }) => (newRule ? [newRule] : []));
    for (let day = 1; day <= 28; day++) {
      for (const person of startDaily(pack, `2027-02-${String(day)}`).cases) {
        expect(person).toMatchObject({ storyId: null, event: null, order: null, companion: null });
        expect(person.rules).toEqual(known);
      }
    }
  });

  it('is always played to the end, costs nothing and allows no help', () => {
    const start = startDaily(pack, '2027-01-01');
    expect(canTakeHint(pack, start)).toBe(false);
    expect(canTakeSecondChance(pack, decide(start, wrong(start)))).toBe(false);
    const done = finish(start, wrong);
    expect(done).toMatchObject({ failed: false, reputation: start.reputation });
    expect(summarize(pack, done)).toMatchObject({ earnings: 0, correct: 0, total: 8 });
    expect(summarize(pack, finish(start))).toMatchObject({ earnings: 8 * pack.daily.pay, marks: Array(8).fill(true) });
    const career = careerOn(8);
    expect(settleShift(pack, career, done)).toBe(career);
  });
});

describe('difficulty', () => {
  const loss = (difficulty: string) => {
    const shift = startShift(pack, careerOn(6), difficulty);
    return shift.reputation - decide(shift, wrong(shift)).reputation;
  };

  it('changes what a mistake costs, never who is guilty', () => {
    expect(loss('gentle')).toBeLessThan(loss('normal'));
    expect(loss('normal')).toBeLessThan(loss('strict'));
    const decisions = (id: string) => startShift(pack, careerOn(12), id).cases.map(({ truth }) => truth.decision);
    expect(decisions('gentle')).toEqual(decisions('strict'));
  });

  it('gives more hints to those who want it easier, and falls back to a known level', () => {
    expect(difficultyOf(pack, 'gentle').hintsPerShift).toBeGreaterThan(difficultyOf(pack, 'strict').hintsPerShift);
    expect(startShift(pack, careerOn(1), 'nightmare').difficulty).toBe(pack.difficulties[0]?.id);
  });
});

describe('opening a case again', () => {
  it('finds the same people from the recipe in the summary', () => {
    for (const shift of [startShift(pack, careerOn(17, { stories: { diva: true } })), startDaily(pack, '2027-03-03')]) {
      const { recipe, mistakes } = summarize(pack, finish(shift, wrong));
      if (!recipe) throw new Error('No recipe');
      const cases = casesOf(pack, recipe);
      expect(cases).toEqual(shift.cases);
      for (const { index, name } of mistakes) expect(cases[index]?.name).toBe(name);
    }
  });
});

describe('what stays when a career starts over', () => {
  const today = { date: '2027-01-05', week: '2027-W01' };
  const record = (profile: Profile, career: Career, shift: ShiftState) => {
    const after = settleShift(pack, career, shift);
    return { ...recordShift(pack, ambitions, profile, shift, { before: [career], after: [after] }, today), after };
  };

  it('collects people and things once, and says what was new', () => {
    const career = careerOn(4);
    const first = record(newProfile(), career, finish(startShift(pack, career)));
    expect(first.profile.album.stories).toEqual(['diva']);
    expect(first.profile.news?.items.length).toBeGreaterThan(8);
    expect(first.profile.news?.achievements).toEqual(expect.arrayContaining(['first_shift', 'first_perfect']));
    const second = record(first.profile, first.after, finish(startShift(pack, first.after)));
    expect(second.profile.news?.items.some((id) => first.profile.album.items.includes(id))).toBe(false);
    expect(second.profile.news?.achievements).not.toContain('first_shift');
    expect(second.profile.counters['shifts']).toBe(2);
  });

  it('has a goal for the week, rewards it once and forgets it without a penalty', () => {
    const goal = goalOf(ambitions, today.week, 20);
    if (!goal) throw new Error('No goal');
    let profile = turnWeek(newProfile(), ambitions, today, 20);
    expect(goalProgress(profile, ambitions)).toMatchObject({ goal, value: 0, done: false });
    const nearly = { ...profile, counters: { [goal.counter]: goal.target } };
    const career = careerOn(20);
    const won = record(nearly, career, finish(startShift(pack, career)));
    expect(won.profile).toMatchObject({ trophies: [ambitions.trophies[0]], news: { goal: { id: goal.id } }, week: { done: true } });
    const again = record(won.profile, career, finish(startShift(pack, career)));
    expect(again.profile.trophies).toHaveLength(1);
    expect(again.profile.news?.goal).toBeNull();
    profile = turnWeek(nearly, ambitions, { ...today, week: '2027-W02' }, 20);
    expect(goalProgress(profile, ambitions)?.value).toBe(0);
    const rich = record({ ...nearly, trophies: ambitions.trophies }, career, finish(startShift(pack, career)));
    expect(rich.money).toBe(ambitions.goalPay);
  });

  it('knows only goals and achievements that can be reached', () => {
    const career = careerOn(31);
    const { profile, after } = record(newProfile(), career, finish(startShift(pack, career)));
    const counters = countersOf(profile, [after]);
    for (const { counter } of [...ambitions.goals, ...ambitions.achievements]) expect(counters).toHaveProperty(counter);
    expect(achieved(ambitions, { ...counters, days: 30 })).toContain('a_month');
  });
});

describe('office colors', () => {
  it('are bought once and can be changed back for nothing', () => {
    const paint = pack.paints.find(({ part, cost }) => part === 'wall' && cost > 0);
    if (!paint) throw new Error('No paint');
    const poor = careerOn(5);
    expect(paintOffice(pack, poor, paint.id)).toBe(poor);
    const painted = paintOffice(pack, careerOn(5, { money: 1000 }), paint.id);
    expect(painted).toMatchObject({ money: 1000 - paint.cost, wall: paint.id });
    const back = paintOffice(pack, painted, poor.wall);
    expect(back).toMatchObject({ money: painted.money, wall: poor.wall });
    expect(paintOffice(pack, back, paint.id).money).toBe(painted.money);
  });
});

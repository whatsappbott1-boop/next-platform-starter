import {
  activeRules,
  availableDecisions,
  buildShiftCases,
  defensibleDecisions,
  solve,
  type GameCase,
} from '@/engine';

import { pack } from '..';

const RANDOM_CASES = 1000;

/** Shifts from every day, including overtime, until enough random people were seen. */
function randomCases(count: number, firstSeed: number): GameCase[] {
  const cases: GameCase[] = [];
  for (let seed = firstSeed; cases.length < count; seed++) {
    const day = 1 + (seed % (pack.days.length + 2));
    cases.push(...buildShiftCases(pack, day, seed).filter((person) => person.storyId === null));
  }
  return cases.slice(0, count);
}

const cases = randomCases(RANDOM_CASES, 1);
const describeCase = (person: GameCase) => `${person.id} [${person.truth.scenarios.join(', ')}]`;

describe(`${RANDOM_CASES} random travellers`, () => {
  it('can all be solved from visible evidence, with the intended rules and decision', () => {
    for (const person of cases) {
      // `solve` receives only the evidence. The author's intention stays in `truth`.
      const solution = solve(pack, person.evidence, activeRules(pack, person.day));
      expect([describeCase(person), solution.findings.map((finding) => finding.ruleId).sort(), solution.decision]).toEqual(
        [describeCase(person), [...person.truth.brokenRules].sort(), person.truth.decision],
      );
    }
  });

  it('have exactly one defensible decision each', () => {
    for (const person of cases) {
      expect([describeCase(person), defensibleDecisions(pack, person.evidence, activeRules(pack, person.day))]).toEqual([
        describeCase(person),
        [person.truth.decision],
      ]);
    }
  });

  it('back every broken rule with evidence that can be shown', () => {
    for (const person of cases) {
      const { findings } = solve(pack, person.evidence, activeRules(pack, person.day));
      for (const finding of findings) expect([describeCase(person), finding.clues.length > 0]).toEqual([describeCase(person), true]);
    }
  });

  it('never need a decision that is still locked', () => {
    for (const person of cases) expect(availableDecisions(pack, person.day)).toContain(person.truth.decision);
  });

  it('cover every decision', () => {
    expect(new Set(cases.map((person) => person.truth.decision))).toEqual(new Set(['pass', 'fine', 'seize', 'detain']));
  });
});

describe('fairness', () => {
  const crowd = randomCases(12_000, 50_000);
  const guiltShare = (group: readonly GameCase[]) =>
    group.filter((person) => person.truth.brokenRules.length > 0).length / group.length;
  const average = guiltShare(crowd);

  it('every scenario really occurs', () => {
    const seen = new Set(crowd.flatMap((person) => person.truth.scenarios));
    expect(pack.scenarios.map((scenario) => scenario.id).filter((id) => !seen.has(id))).toEqual([]);
  });

  it.each([
    ['country', (person: GameCase) => String(person.evidence.documents['passport']?.['country'])],
    ['traveller type', (person: GameCase) => person.archetypeId],
    ['look', (person: GameCase) => String(person.lookSeed % 8)],
  ])('guilt does not depend on %s', (_, read) => {
    const groups = new Map<string, GameCase[]>();
    // Late types only exist on harder days, so compare within the days where everyone appears.
    for (const person of crowd.filter((entry) => entry.day >= 8)) {
      groups.set(read(person), [...(groups.get(read(person)) ?? []), person]);
    }
    const base = guiltShare(crowd.filter((entry) => entry.day >= 8));
    expect(groups.size).toBeGreaterThanOrEqual(8);
    for (const group of groups.values()) expect(Math.abs(guiltShare(group) - base)).toBeLessThan(0.08);
  });

  it('nervousness is a weak clue, not proof', () => {
    const nervous = crowd.filter((person) => person.mood === 3);
    const calm = crowd.filter((person) => person.mood === 0);
    expect(nervous.some((person) => person.truth.brokenRules.length === 0)).toBe(true);
    expect(calm.some((person) => person.truth.brokenRules.length > 0)).toBe(true);
    expect(Math.abs(guiltShare(nervous) - average)).toBeLessThan(0.15);
  });

  it('no rule can read behaviour, because evidence does not contain it', () => {
    for (const person of crowd.slice(0, 200)) {
      expect(Object.keys(person.evidence).sort()).toEqual(['answers', 'documents', 'items', 'world']);
      expect(person.evidence.answers).not.toHaveProperty(pack.mood.question);
    }
  });
});

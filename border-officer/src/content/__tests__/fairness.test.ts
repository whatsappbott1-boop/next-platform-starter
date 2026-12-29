import {
  availableDecisions,
  buildShiftCases,
  defensibleDecisions,
  hintFor,
  newCareer,
  solve,
  startShift,
  type GameCase,
} from '@/engine';

import { airports } from '../airports';

const RANDOM_CASES = 1000;

describe.each(airports.map((pack) => [pack.id, pack] as const))('%s', (_airport, pack) => {
  const ALL_DAYS = pack.days.length + pack.circulars.length;

  /** Shifts from every day and every order of overtime, until enough random people were seen. */
  function randomCases(count: number, firstSeed: number): GameCase[] {
    const cases: GameCase[] = [];
    for (let seed = firstSeed; cases.length < count; seed++) {
      const day = 1 + (seed % ALL_DAYS);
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
        const solution = solve(pack, person.evidence, person.rules);
        expect([describeCase(person), solution.findings.map((finding) => finding.ruleId).sort(), solution.decision]).toEqual(
          [describeCase(person), [...person.truth.brokenRules].sort(), person.truth.decision],
        );
      }
    });

    it('have exactly one defensible decision each', () => {
      for (const person of cases) {
        expect([describeCase(person), defensibleDecisions(pack, person.evidence, person.rules)]).toEqual([
          describeCase(person),
          [person.truth.decision],
        ]);
      }
    });

    it('back every broken rule with evidence that can be shown', () => {
      for (const person of cases) {
        const { findings } = solve(pack, person.evidence, person.rules);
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

    // From day 8 on the tutorial days and their few rules no longer blur the picture.
    const later = crowd.filter((person) => person.day >= 8);

    it('nervousness points in the right direction and is still no proof', () => {
      const shares = [0, 1, 2, 3].map((mood) => guiltShare(later.filter((person) => person.mood === mood)));
      expect(shares).toEqual([...shares].sort((a, b) => a - b));
      for (const share of shares) {
        expect(share).toBeGreaterThan(0.2);
        expect(share).toBeLessThan(0.82);
      }
    });

    it('a confession is no proof either', () => {
      const confessed = later.filter((person) => person.evidence.answers['contents'] === 'admit');
      expect(confessed.length).toBeGreaterThan(200);
      expect(guiltShare(confessed)).toBeLessThan(0.85);
    });

    it('squirming happens to honest people and stays outside the evidence', () => {
      const squirmed = crowd.filter((person) => Object.keys(person.tells).length > 0);
      expect(squirmed.some((person) => person.truth.brokenRules.length === 0)).toBe(true);
      expect(guiltShare(squirmed)).toBeLessThan(0.9);
      for (const person of squirmed) expect(Object.keys(person.answers)).toEqual(expect.arrayContaining(Object.keys(person.tells)));
    });

    it('no rule can read behaviour, because evidence does not contain it', () => {
      for (const person of crowd.slice(0, 200)) {
        expect(Object.keys(person.evidence).sort()).toEqual(['answers', 'documents', 'items', 'world']);
        expect(person.evidence.answers).not.toHaveProperty(pack.mood.question);
      }
    });
  });

  describe('every part of the desk matters', () => {
    const crowd = randomCases(6_000, 90_000);
    /** How often somebody is right who never looks at these rules. */
    const accuracyWithout = (skipped: (rule: (typeof pack.rules)[number]) => boolean, from: number) => {
      const people = crowd.filter((person) => person.day >= from);
      const ignored = new Set(pack.rules.filter(skipped).map(({ id }) => id));
      const right = people.filter((person) => {
        const seen = person.rules.filter((id) => !ignored.has(id));
        return solve(pack, person.evidence, seen).decision === person.truth.decision;
      });
      return right.length / people.length;
    };

    it('players who never ask a question are wrong about every fourth traveler', () => {
      expect(accuracyWithout(({ station }) => station === 'talk', 7)).toBeLessThan(0.8);
    });

    it('players who never check a document for itself, or never open a bag, pay for it too', () => {
      // Documents matter twice: these rules alone, and as what the answers are compared with.
      expect(accuracyWithout(({ station }) => station === 'docs', 7)).toBeLessThan(0.9);
      expect(accuracyWithout(({ station }) => station === 'bag', 7)).toBeLessThan(0.7);
    });

    it('a hint alone does not decide the case', () => {
      const groups = new Map<string, Map<string, number>>();
      for (const person of crowd) {
        const { clear, ruledOut } = hintFor(pack, person);
        const key = `${String(clear)}/${String(ruledOut)}`;
        const group = groups.get(key) ?? new Map<string, number>();
        group.set(person.truth.decision, (group.get(person.truth.decision) ?? 0) + 1);
        groups.set(key, group);
      }
      const bestGuess = [...groups.values()].reduce((sum, group) => sum + Math.max(...group.values()), 0);
      expect(bestGuess / crowd.length).toBeLessThan(0.7);
    });
  });

  describe('conversation', () => {
    it('does not repeat a line soon after it was heard', () => {
      let career = newCareer(pack, 77);
      const heard = new Map<string, number>();
      const gaps: number[] = [];
      let turn = 0;
      for (let day = 1; day <= pack.days.length; day++) {
        for (const person of startShift(pack, career).cases) {
          turn += 1;
          for (const { text } of [person.greeting, ...Object.values(person.answers)]) {
            const last = heard.get(text);
            if (last !== undefined) gaps.push(turn - last);
            heard.set(text, turn);
          }
        }
        career = { ...career, day: day + 1, totals: { ...career.totals, shifts: day } };
      }
      gaps.sort((a, b) => a - b);
      expect(gaps[Math.floor(gaps.length / 2)]).toBeGreaterThanOrEqual(12);
      // Nobody says what the person right before them has said, except for rare answers.
      expect(gaps.filter((gap) => gap < 3).length / gaps.length).toBeLessThan(0.05);
    });
  });
});

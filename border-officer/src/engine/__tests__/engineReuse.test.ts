import { activeRules } from '../days';
import { defensibleDecisions, solve } from '../evaluate';
import { newCareer, reduceShift, settleShift, startShift } from '../shift';
import { validateContent } from '../validate';
import { libraryGame } from '../__fixtures__/libraryGame';

describe('the engine with a different game', () => {
  it('accepts the content pack', () => {
    expect(validateContent(libraryGame)).toEqual([]);
  });

  it('builds fair cases and runs a career', () => {
    let career = newCareer(libraryGame, 11);
    for (let i = 0; i < 6; i++) {
      let shift = startShift(libraryGame, career);
      while (shift.phase !== 'finished') {
        const person = shift.cases[shift.index]!;
        const rules = activeRules(libraryGame, shift.day);
        const { decision } = solve(libraryGame, person.evidence, rules);
        expect(decision).toBe(person.truth.decision);
        expect(defensibleDecisions(libraryGame, person.evidence, rules)).toHaveLength(1);
        shift = reduceShift(libraryGame, shift, { type: 'decide', decision, elapsedMs: 0 });
        shift = reduceShift(libraryGame, shift, { type: 'next' });
      }
      career = settleShift(libraryGame, career, shift);
    }
    expect(career.day).toBe(7);
    expect(career.totals.correct).toBe(30);
  });

  it('reports broken references', () => {
    const broken = {
      ...libraryGame,
      scenarios: libraryGame.scenarios.map((scenario) => ({ ...scenario, breaks: ['nope'] })),
      days: [{ ...libraryGame.days[0]!, newRule: 'late' }, { ...libraryGame.days[1]!, newRule: 'late' }],
    };
    const problems = validateContent(broken);
    expect(problems).toContain('Scenario "overdue": unknown rule "nope"');
    expect(problems).toContain('Rule "late" is introduced twice');
    expect(problems).toContain('Rule "lied_about_damage" is never introduced');
  });
});

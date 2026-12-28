import { activeRules, buildShiftCases, newCareer, reduceShift, settleShift, startShift, currentCase, speedBonus, validateContent } from '@/engine';

import { pack } from '..';
import { rankFor } from '../ranks';
import { specials } from '../stories';

describe('content', () => {
  it('has no broken references', () => {
    expect(validateContent(pack)).toEqual([]);
  });

  it('has the promised size', () => {
    expect({
      days: pack.days.length,
      people: pack.archetypes.length,
      items: pack.items.length,
      rules: pack.rules.length,
      stories: specials.length,
    }).toEqual({ days: 15, people: 12, items: 40, rules: 12, stories: 5 });
  });

  it('introduces every rule once and never two on a day', () => {
    const introduced = pack.days.flatMap(({ newRule }) => newRule ?? []);
    expect([...introduced].sort()).toEqual(pack.rules.map(({ id }) => id).sort());
    expect(new Set(introduced).size).toBe(introduced.length);
    for (const { day } of pack.days) {
      expect(activeRules(pack, day).length - activeRules(pack, day - 1).length).toBeLessThanOrEqual(1);
    }
  });

  it('shows every story once', () => {
    const met = pack.days.flatMap(({ day }) => buildShiftCases(pack, day, 99).flatMap(({ storyId }) => storyId ?? []));
    expect([...met].sort()).toEqual(pack.stories.map(({ id }) => id).sort());
  });

  it('uses every item and every type of traveler', () => {
    const items = new Set<string>();
    const people = new Set<string>();
    for (let seed = 0; seed < 60; seed++) {
      for (const person of buildShiftCases(pack, 1 + (seed % 16), seed)) {
        people.add(person.archetypeId);
        for (const { itemId } of person.evidence.items) items.add(itemId);
      }
    }
    expect(people.size).toBe(12);
    expect(items.size).toBe(40);
  });

  it('lets a decent player afford a good part of the upgrades in fifteen days', () => {
    let career = newCareer(pack, 5);
    for (let day = 1; day <= 15; day++) {
      let shift = startShift(pack, career);
      while (shift.phase !== 'finished') {
        const right = currentCase(shift).truth.decision;
        // One mistake a day and thirty seconds per person.
        const decision = shift.index === 3 ? (right === 'pass' ? 'fine' : 'pass') : right;
        shift = reduceShift(pack, reduceShift(pack, shift, { type: 'decide', decision, elapsedMs: 30_000 }), { type: 'next' });
      }
      career = settleShift(pack, career, shift);
    }
    const everything = pack.upgrades.flatMap(({ levels }) => levels).reduce((sum, { cost }) => sum + cost, 0);
    expect(career.day).toBe(16);
    expect(career.money).toBeGreaterThan(everything * 0.6);
    expect(career.money).toBeLessThan(everything);
    expect(speedBonus(pack, 30_000)).toBeGreaterThan(0);
  });

  it('gives a rank for every result', () => {
    expect([rankFor(120, 120), rankFor(108, 120), rankFor(90, 120), rankFor(1, 120), rankFor(0, 0)].map(({ rank }) => rank)).toEqual([
      'legend',
      'expert',
      'solid',
      'rookie',
      'rookie',
    ]);
  });
});

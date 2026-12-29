import {
  activeRules,
  buildShiftCases,
  circularOn,
  currentCase,
  lastDay,
  newCareer,
  reduceShift,
  settleShift,
  startShift,
  validateContent,
  type Career,
} from '@/engine';

import { pack } from '..';
import { rankFor } from '../ranks';
import { sequels, specials } from '../stories';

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
    }).toEqual({ days: 15, people: 12, items: 41, rules: 12, stories: 5 });
  });

  it('introduces every rule once and never two on a day', () => {
    const introduced = pack.days.flatMap(({ newRule }) => newRule ?? []);
    expect([...introduced].sort()).toEqual(pack.rules.map(({ id }) => id).sort());
    expect(new Set(introduced).size).toBe(introduced.length);
    for (const { day } of pack.days) {
      expect(activeRules(pack, day).length - activeRules(pack, day - 1).length).toBeLessThanOrEqual(1);
    }
  });

  it('shows every story once, and lets every special traveler come back later', () => {
    const until = Math.max(...pack.visits.map(({ day }) => day));
    const met = Array.from({ length: until }, (_, index) => index + 1).flatMap((day) => buildShiftCases(pack, day, 99).flatMap(({ storyId }) => storyId ?? []));
    expect([...met].sort()).toEqual(pack.stories.map(({ id }) => id).sort());
    expect(sequels.map(({ sequel }) => sequel?.of).sort()).toEqual(specials.map(({ id }) => id).sort());
  });

  it('lets a special traveler remember how the first meeting went', () => {
    for (const { story, day } of pack.visits) {
      const def = pack.stories.find(({ id }) => id === story);
      if (!def?.sequel) continue;
      const greetings = [true, false].map((good) => {
        const career: Career = { ...newCareer(pack, 5), day, stories: { [def.sequel?.of ?? '']: good } };
        return startShift(pack, career).cases.find(({ storyId }) => storyId === story)?.greeting.text;
      });
      expect(greetings).toEqual([def.sequel.good, def.sequel.bad]);
    }
  });

  it('has a new order for every day of overtime until all have been used', () => {
    const first = lastDay(pack) + 1;
    const round = (start: number) => pack.circulars.map((_, index) => circularOn(pack, start + index)?.id);
    expect(circularOn(pack, first - 1)).toBeNull();
    for (const start of [first, first + pack.circulars.length]) expect(new Set(round(start)).size).toBe(pack.circulars.length);
    for (let day = first; day < first + pack.circulars.length; day++) {
      for (const rule of circularOn(pack, day)?.suspends ?? []) expect(activeRules(pack, day)).not.toContain(rule);
    }
  });

  it('never suspends the rule that a returning traveler breaks', () => {
    for (const { story, day } of pack.visits) {
      const { breaks } = pack.stories.find(({ id }) => id === story) ?? { breaks: [] };
      expect(activeRules(pack, day)).toEqual(expect.arrayContaining([...breaks]));
    }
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
    // Everything but the golden stamp, which waits for the finale.
    expect(items.size).toBe(40);
  });

  /** One mistake a day and thirty seconds per person: seven of eight right. */
  const decentCareer = (days: number): Career => {
    let career = newCareer(pack, 5);
    while (career.day <= days) {
      let shift = startShift(pack, career);
      while (shift.phase !== 'finished') {
        const right = currentCase(shift).truth.decision;
        const decision = shift.index === 3 ? (right === 'pass' ? 'fine' : 'pass') : right;
        shift = reduceShift(pack, reduceShift(pack, shift, { type: 'decide', decision, elapsedMs: 30_000 }), { type: 'next' });
      }
      career = settleShift(pack, career, shift);
    }
    return career;
  };
  const price = (costs: readonly { readonly cost: number }[]) => costs.reduce((sum, { cost }) => sum + cost, 0);

  it('lets a decent player afford a good part of the upgrades in fifteen days', () => {
    const { money, totals } = decentCareer(15);
    const everything = price(pack.upgrades.flatMap(({ levels }) => levels));
    expect(totals.shifts).toBe(15);
    expect(money).toBeGreaterThan(everything * 0.6);
    expect(money).toBeLessThan(everything);
  });

  it('still has something to save up for after thirty days', () => {
    const everything = price([...pack.upgrades.flatMap(({ levels }) => levels), ...pack.decorations]);
    expect(decentCareer(30).money).toBeLessThan(everything);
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

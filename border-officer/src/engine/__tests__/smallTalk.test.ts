import { airports } from '@/content/airports';

import { currentCase, newCareer, reactionTo, reduceShift, remarkOn, solve, startShift, type ContentPack, type ShiftState } from '..';

const shiftOn = (pack: ContentPack, day: number, seed = 7) => startShift(pack, { ...newCareer(pack, seed), day, reputation: 100 });
const decide = (pack: ContentPack, shift: ShiftState, decision: string) => reduceShift(pack, shift, { type: 'decide', decision, elapsedMs: 30_000 });

describe.each(airports.map((pack) => [pack.id, pack] as const))('what people say at %s', (_id, pack) => {
  it('about the decision fits what happened, and is never the same twice in a shift', () => {
    const kinds = new Set<string>();
    for (const [seed, day] of [[1, 4], [2, 8], [3, 12], [4, 15], [5, 21]] as const) {
      for (const choose of pack.decisions.map(({ id }) => id)) {
        let shift = shiftOn(pack, day, seed);
        const heard: string[] = [];
        while (shift.phase === 'inspecting') {
          const person = currentCase(shift);
          shift = decide(pack, shift, choose);
          const reaction = reactionTo(pack, shift);
          const correct = person.truth.decision;
          const expected =
            choose === correct
              ? [`right.${choose}`]
              : correct === 'pass'
                ? ['wronged']
                : choose === 'pass'
                  ? ['slipped']
                  : ['lenient', 'harsh'];
          expect(expected).toContain(reaction?.kind);
          kinds.add(String(reaction?.kind));
          heard.push(String(reaction?.line.text));
          shift = reduceShift(pack, shift, { type: 'next' });
        }
        // Eight people can use up the smallest decks, but nobody repeats the one before.
        heard.forEach((text, index) => expect(text).not.toBe(heard[index - 1]));
      }
    }
    expect([...kinds].sort()).toEqual(['harsh', 'lenient', 'right.detain', 'right.fine', 'right.pass', 'right.seize', 'slipped', 'wronged']);
  });

  it('about their things comes from everybody in the same way, guilty or not', () => {
    const plain = [pack.baseline.safeTag, ...(pack.baseline.packs ?? [])];
    const tagsOf = (id: string) => pack.items.find((item) => item.id === id)?.tags ?? [];
    let hidden = 0;
    for (let seed = 0; seed < 40; seed += 1) {
      const { cases, context } = shiftOn(pack, 1 + (seed % 20), seed);
      for (const person of cases) {
        const ordinary = person.evidence.items.filter(({ itemId, qty, hidden: stashed }) => !stashed && qty < 3 && tagsOf(itemId).every((tag) => plain.includes(tag)));
        const speaking = person.evidence.items.filter(({ itemId }) => remarkOn(pack, person, itemId, context.turn));
        // Silence would only mean "this is an everyday thing", which the X-ray says anyway.
        expect(speaking).toHaveLength(person.evidence.items.length - ordinary.length + Math.min(1, ordinary.length));
        for (const { itemId, hidden: stashed } of speaking) {
          const line = remarkOn(pack, person, itemId, context.turn);
          expect(line).toEqual(remarkOn(pack, { ...person, truth: { ...person.truth, decision: 'pass' } }, itemId, context.turn));
          if (stashed) hidden += 1;
          expect(pack.remarks.hidden.includes(String(line?.text))).toBe(stashed === true);
        }
      }
    }
    expect(hidden).toBeGreaterThan(0);
  });
});

describe.each(airports.map((pack) => [pack.id, pack] as const))('roundabout answers at %s', (_id, pack) => {
  const plain: ContentPack = { ...pack, questions: pack.questions.map(({ roundabout: _way, ...question }) => question) };
  const ways = pack.questions.flatMap(({ id, roundabout }) => (roundabout ? [{ id, ...roundabout }] : []));

  it('change the words and nothing else', () => {
    const found = new Map(ways.map(({ id }) => [id, 0]));
    let answers = 0;
    for (let seed = 0; seed < 90; seed += 1) {
      const day = 1 + (seed % 30);
      const before = shiftOn(plain, day, seed).cases;
      shiftOn(pack, day, seed).cases.forEach((person, index) => {
        const other = before[index];
        expect({ ...person, answers: null }).toEqual({ ...other, answers: null });
        expect(solve(pack, person.evidence, person.rules)).toEqual(solve(plain, person.evidence, person.rules));
        answers += 1;
        for (const [id, line] of Object.entries(person.answers)) {
          const way = ways.find((entry) => entry.id === id);
          if (!way?.lines.includes(line.text)) {
            expect(line).toEqual(other?.answers[id]);
            continue;
          }
          found.set(id, (found.get(id) ?? 0) + 1);
          expect(day).toBeGreaterThanOrEqual(way.fromDay);
          const today = Number(person.evidence.world['today']);
          const month = (date: number) => new Date(date * 86_400_000).getUTCMonth();
          if (id === 'stay') {
            expect(line.params['until']).toBe(today + Number(person.evidence.answers['stay']));
            expect(month(Number(line.params['until']))).toBe(month(today));
          } else {
            expect(line.params['seal']).toBe(pack.tables['seals']?.[String(person.evidence.answers[id])]);
          }
        }
      });
    }
    // Now and then, so that it stays a surprise.
    for (const count of found.values()) {
      expect(count / answers).toBeGreaterThan(0.05);
      expect(count / answers).toBeLessThan(0.4);
    }
  });
});

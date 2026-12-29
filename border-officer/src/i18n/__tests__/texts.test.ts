import { pack } from '@/content';
import { sequels, specials } from '@/content/stories';
import { buildShiftCases, solve, activeRules } from '@/engine';

import { createTranslator, dictionaries } from '..';
import { fieldFormat, formatValue } from '../formatValue';
import { uiEn } from '../ui.en';
import { uiTr } from '../ui.tr';

const { tr, en } = dictionaries;
const placeholders = (text: string) => [...text.matchAll(/\{(\w+)\}/g)].map((match) => match[1]).sort();

/** Every key that the game builds from data at run time. */
function keysFromData(): string[] {
  const { archetypes, circulars, decisions, decorations, documents, guide, items, pools, questions, rules, scenarios, tables, tells, upgrades } = pack;
  const texts = [
    ...questions.flatMap(({ lines }) => Object.values(lines).flat()),
    ...pack.mood.calmLines,
    ...pack.mood.nervousLines,
    ...archetypes.flatMap(({ greetings }) => greetings),
    ...scenarios.flatMap(({ ops }) => ops.flatMap((op) => ('setAnswer' in op && op.line ? [op.line] : []))),
    ...tells.lines,
    ...pack.stories.flatMap((story) => [...(story.sequel ? [story.sequel.good, story.sequel.bad] : [story.greeting]), story.moodLine, ...Object.values(story.answers).map(({ line }) => line)]),
  ];
  return [
    ...texts,
    ...archetypes.map(({ id }) => `type.${id}`),
    ...decisions.map(({ id }) => `decision.${id}`),
    ...documents.flatMap(({ id, fields }) => [`doc.${id}`, ...fields.map((field) => `doc.${id}.${field.id}`)]),
    ...guide.map(({ id }) => `guide.${id}`),
    ...items.flatMap(({ id, tags, material }) => [`item.${id}.name`, `item.${id}.inline`, `material.${material}`, ...tags.map((tag) => `tag.${tag}`)]),
    ...(pools['purposes'] ?? []).map((id) => `purpose.${id}`),
    ...questions.map(({ id }) => `question.${id}`),
    ...rules.flatMap(({ id }) => ['name', 'text', 'why', 'hint'].map((part) => `rule.${id}.${part}`)),
    ...scenarios.flatMap(({ id, kind }) => (kind === 'decoy' ? [`note.${id}`] : [])),
    ...Object.entries(tables['seals'] ?? {}).flatMap(([country, seal]) => [`country.${country}`, `seal.${String(seal)}`]),
    ...Object.keys(tables).map((id) => `table.${id}`),
    ...Object.keys(pack.world).map((id) => `world.${id}`),
    ...[0, 1, 2, 3].map((level) => `mood.${level}`),
    'note.honest_tell',
    ...['docs', 'bag', 'talk'].map((station) => `hint.clear.${station}`),
    ...pack.days.flatMap(({ day }) => [`day.${day}.title`, `day.${day}.memo`]),
    ...circulars.flatMap(({ id }) => [`circular.${id}.title`, `circular.${id}.text`]),
    ...decorations.flatMap(({ id }) => [`decor.${id}.name`, `decor.${id}.text`]),
    ...specials.map(({ id }) => `souvenir.${id}`),
    ...[...specials, ...sequels].flatMap(({ id }) => ['title', 'good', 'bad'].map((part) => `story.${id}.${part}`)),
    ...upgrades.flatMap(({ id, levels }) => [
      `upgrade.${id}.name`,
      `upgrade.${id}.text`,
      ...levels.map((_, index) => `upgrade.${id}.${index + 1}`),
      ...levels.flatMap(({ effect }) => (effect.checks ?? []).map((rule) => `desk.scan.${rule}`)),
    ]),
  ];
}

describe('texts', () => {
  it('have the same keys in both languages, and interface and content never collide', () => {
    expect(Object.keys(en).sort()).toEqual(Object.keys(tr).sort());
    const contentKeys = Object.keys(tr).length - Object.keys(uiTr).length;
    expect(contentKeys).toBeGreaterThan(0);
    expect(Object.keys(uiEn).sort()).toEqual(Object.keys(uiTr).sort());
  });

  it.each(['tr', 'en'] as const)('are never empty and always finished (%s)', (language) => {
    const bad = Object.entries(dictionaries[language]).filter(([, text]) => text.trim() !== text || text.length === 0 || /TODO|FIXME|\?\?\?|lorem/i.test(text));
    expect(bad).toEqual([]);
  });

  it('use the same placeholders in both languages', () => {
    const different = Object.keys(tr).filter((key) => placeholders(tr[key] ?? '').join() !== placeholders(en[key] ?? '').join());
    expect(different).toEqual([]);
  });

  it('exist for every key that the data asks for', () => {
    expect([...new Set(keysFromData())].filter((key) => !(key in tr) || !(key in en))).toEqual([]);
  });

  it('are all used', () => {
    const fromData = new Set(keysFromData());
    const unused = Object.keys(tr).filter((key) => !(key in uiTr) && !fromData.has(key));
    // Materials are data for the artist; everything else must be reachable.
    expect(unused).toEqual([]);
  });

  it('contain no Turkish in the English version', () => {
    expect(Object.entries(en).filter(([, text]) => /[ğışİĞŞ]/.test(text))).toEqual([]);
  });

  it('were really translated', () => {
    const allowed = /^(item|country|say|story|doc|purpose|type|tag|material|app|common)\./;
    const same = Object.keys(tr).filter((key) => tr[key] === en[key] && !allowed.test(key));
    expect(same).toEqual([]);
  });
});

describe.each(['tr', 'en'] as const)('spoken lines and documents (%s)', (language) => {
  const translator = createTranslator(language);
  const people = Array.from({ length: 54 }, (_, seed) => buildShiftCases(pack, 1 + (seed % 27), seed)).flat();

  it('have no holes', () => {
    const holes: string[] = [];
    for (const person of people) {
      const lines = [
        ...[person.greeting, ...Object.values(person.answers)].map((line) => translator.say(line)),
        ...Object.values(person.tells).map((tell) => translator.content(tell)),
      ];
      const values = Object.entries(person.evidence.documents).flatMap(([doc, fields]) =>
        Object.entries(fields).map(([field, value]) => formatValue(translator, fieldFormat(pack, doc, field), field, value)),
      );
      holes.push(...[...lines, ...values].filter((text) => text === '' || /[{}]|undefined|NaN|^\w+\.\w+\./.test(text)));
    }
    expect(holes).toEqual([]);
  });

  it('let the player recognise a different purpose or length of stay', () => {
    for (const person of people) {
      const { findings } = solve(pack, person.evidence, activeRules(pack, person.day));
      const claim = findings.find(({ ruleId }) => ruleId === 'story_mismatch')?.clues.find((clue) => clue.kind === 'answer');
      if (claim?.kind !== 'answer' || claim.question !== 'stay') continue;
      const line = person.answers['stay'];
      expect(line && translator.say(line)).toContain(String(claim.value));
    }
  });

  it('format numbers, dates and durations', () => {
    expect(translator.number(1234567)).toBe(language === 'tr' ? '1.234.567' : '1,234,567');
    expect(translator.number(45)).toBe('45');
    expect(translator.date(26_449)).toBe(language === 'tr' ? '1 Haz 2042' : 'Jun 1, 2042');
    expect(translator.duration(245_000)).toBe('4:05');
  });
});

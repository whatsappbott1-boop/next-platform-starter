import { airports } from '@/content/airports';
import { ambitions } from '@/content/ambitions';
import { isLesson } from '@/content/stories';
import { buildShiftCases, solve, type ContentPack } from '@/engine';

import { createTranslator, dictionaries, languages } from '..';
import { fieldOf, formatValue } from '../formatValue';
import { uiEn } from '../ui.en';
import { uiTr } from '../ui.tr';

const { tr } = dictionaries;
const placeholders = (text: string) => [...text.matchAll(/\{(\w+)\}/g)].map((match) => match[1]).sort();
const others = languages.map(({ id }) => id).filter((id) => id !== 'tr');

/** Every key that the game builds from data at run time. */
function keysFromData(pack: ContentPack): string[] {
  const { archetypes, circulars, decisions, decorations, documents, guide, items, pools, questions, rules, scenarios, stories, tables, tells, upgrades } = pack;
  const guests = stories.filter(({ id }) => !isLesson(id));
  const spoken = [
    ...questions.flatMap(({ lines }) => Object.values(lines).flat()),
    ...questions.flatMap(({ id, roundabout }) => (roundabout ? [...roundabout.lines, `note.roundabout.${id}`] : [])),
    ...items.flatMap(({ remarks }) => remarks),
    ...pack.remarks.many.lines,
    ...pack.remarks.hidden,
    ...Object.values(pack.reactions.right).flat(),
    ...(['wronged', 'slipped', 'lenient', 'harsh'] as const).flatMap((kind) => pack.reactions[kind]),
    ...pack.mood.calmLines,
    ...pack.mood.nervousLines,
    ...archetypes.flatMap(({ greetings }) => greetings),
    ...scenarios.flatMap(({ ops }) => ops.flatMap((op) => ('setAnswer' in op && op.line ? [op.line] : []))),
    ...tells.lines,
    ...Object.values(pack.pressing.slips).flat(),
    ...pack.pressing.honest,
    ...stories.flatMap((story) => [...(story.sequel ? [story.sequel.good, story.sequel.bad] : [story.greeting]), story.moodLine, ...Object.values(story.answers).map(({ line }) => line)]),
  ];
  const last = pack.finale?.day;
  return [
    ...spoken,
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
    ...(pack.orders.list.length > 0 ? ['note.order_right', 'note.order_wrong'] : []),
    ...(pack.baseline.packs ?? []).map((tag) => `absent.${tag}`),
    ...['docs', 'bag', 'talk'].map((station) => `hint.clear.${station}`),
    ...[...pack.days.map(({ day }) => day), ...(last === undefined ? [] : [last])].flatMap((day) => [`day.${day}.title`, `day.${day}.memo`]),
    ...circulars.flatMap(({ id }) => [`circular.${id}.title`, `circular.${id}.text`]),
    ...decorations.flatMap(({ id }) => [`decor.${id}.name`, `decor.${id}.text`]),
    ...pack.paints.map(({ id }) => `paint.${id}`),
    ...guests.filter(({ sequel }) => !sequel).map(({ id }) => `souvenir.${id}`),
    ...guests.flatMap(({ id }) => ['title', 'good', 'bad'].map((part) => `story.${id}.${part}`)),
    ...pack.events.list.flatMap(({ id }) => ['title', 'text', 'short'].map((part) => `event.${id}.${part}`)),
    ...pack.orders.list.flatMap(({ id, right }) => [`order.${id}.note`, ...(right ? [] : [`order.${id}.obeyed`, `order.${id}.refused`])]),
    ...pack.news.flatMap(({ id }) => [`news.${id}.title`, `news.${id}.text`]),
    ...pack.difficulties.flatMap(({ id }) => [`difficulty.${id}.name`, `difficulty.${id}.text`]),
    ...(pack.finale ? ['best', 'good', 'bad'].flatMap((id) => [`ending.${id}.title`, `ending.${id}.text`]) : []),
    ...upgrades.flatMap(({ id, levels }) => [
      `upgrade.${id}.name`,
      `upgrade.${id}.text`,
      ...levels.map((_, index) => `upgrade.${id}.${index + 1}`),
      ...levels.flatMap(({ effect }) => (effect.checks ?? []).map((rule) => `desk.scan.${rule}`)),
    ]),
    'app.airport',
    'app.airport.about',
  ];
}

/** The text that a pack really uses for a key: its own, if it has one. */
const resolve = (pack: ContentPack, key: string) => (`${pack.id}.${key}` in tr ? `${pack.id}.${key}` : key);
const asked = new Set([
  ...airports.flatMap((pack) => keysFromData(pack).map((key) => resolve(pack, key))),
  ...ambitions.goals.map(({ id }) => `goal.${id}`),
  ...ambitions.trophies.map((id) => `trophy.${id}`),
  ...ambitions.achievements.flatMap(({ id }) => [`achievement.${id}.name`, `achievement.${id}.text`]),
]);

describe('texts', () => {
  it('have the same keys in every language, and interface and content never collide', () => {
    for (const id of others) expect([id, Object.keys(dictionaries[id]).sort()]).toEqual([id, Object.keys(tr).sort()]);
    const contentKeys = Object.keys(tr).length - Object.keys(uiTr).length;
    expect(contentKeys).toBeGreaterThan(0);
    expect(Object.keys(uiEn).sort()).toEqual(Object.keys(uiTr).sort());
  });

  it.each(languages.map(({ id }) => id))('are never empty and always finished (%s)', (language) => {
    const bad = Object.entries(dictionaries[language]).filter(([, text]) => text.trim() !== text || text.length === 0 || /TODO|FIXME|\?\?\?|[Ll]orem ipsum/.test(text));
    expect(bad).toEqual([]);
  });

  it.each(others)('use the same placeholders everywhere (%s)', (id) => {
    const different = Object.keys(tr).filter((key) => placeholders(tr[key] ?? '').join() !== placeholders(dictionaries[id][key] ?? '').join());
    expect(different).toEqual([]);
  });

  it('exist for every key that the data asks for', () => {
    expect([...asked].filter((key) => !(key in tr))).toEqual([]);
  });

  it('are all used', () => {
    const unused = Object.keys(tr).filter((key) => !(key in uiTr) && !asked.has(key));
    expect(unused).toEqual([]);
  });

  it.each(others)('contain no Turkish in other versions (%s)', (id) => {
    expect(Object.entries(dictionaries[id]).filter(([, text]) => /[ğışİĞŞ]/.test(text))).toEqual([]);
  });

  it.each(others)('were really translated (%s)', (id) => {
    // Names and short words can be the same by chance.
    const allowed = /^(polar\.)?(item|country|say|story|doc|purpose|type|tag|material|app|common|album\.count|paint|trophy|decor|upgrade\.xray\.name)\b/;
    const same = Object.keys(tr).filter((key) => tr[key] === dictionaries[id][key] && !allowed.test(key));
    expect(same).toEqual([]);
  });
});

const combinations = languages.flatMap(({ id }) => airports.map((pack) => [id, pack.id, pack] as const));

describe.each(combinations)('spoken lines and documents (%s, %s)', (language, airport, pack) => {
  const translator = createTranslator(language, airport);
  const people = Array.from({ length: 54 }, (_, seed) => buildShiftCases(pack, 1 + (seed % 30), seed)).flat();

  it('have no holes', () => {
    const holes: string[] = [];
    for (const person of people) {
      const lines = [
        ...[person.greeting, ...Object.values(person.answers)].map((line) => translator.say(line)),
        ...Object.values(person.tells).map((tell) => translator.content(tell)),
      ];
      const values = Object.entries(person.evidence.documents).flatMap(([doc, fields]) =>
        Object.entries(fields).map(([field, value]) => formatValue(translator, fieldOf(pack, doc, field), value)),
      );
      holes.push(...[...lines, ...values].filter((text) => text === '' || /[{}]|undefined|NaN|^\w+\.\w+\./.test(text)));
    }
    expect(holes).toEqual([]);
  });

  it('let the player recognise a different country, purpose or length of stay', () => {
    for (const person of people) {
      const origin = person.answers['origin'];
      const { country, seal } = origin?.params ?? {};
      if (origin && country !== undefined) {
        // By its name, or by the seal that the passport check shows.
        expect(translator.say(origin)).toContain(translator.content(seal === undefined ? `country.${country}` : `seal.${seal}`));
        if (seal !== undefined) expect(seal).toBe(pack.tables['seals']?.[country]);
      }
      const { findings } = solve(pack, person.evidence, person.rules);
      const claim = findings.find(({ ruleId }) => ruleId === 'story_mismatch')?.clues.find((clue) => clue.kind === 'answer');
      if (claim?.kind !== 'answer' || (claim.question !== 'stay' && claim.question !== 'companion')) continue;
      const line = person.answers[claim.question];
      const until = line?.params['until'];
      const number = until === undefined ? claim.value : new Date(Number(until) * 86_400_000).getUTCDate();
      expect(line && translator.say(line)).toContain(String(number));
    }
  });
});

describe('numbers, dates and durations', () => {
  it.each([
    ['tr', '1.234.567', '1 Haz 2042'],
    ['en', '1,234,567', 'Jun 1, 2042'],
    ['de', '1.234.567', '1. Juni 2042'],
    ['es', '1.234.567', '1 jun 2042'],
  ] as const)('look right (%s)', (language, number, date) => {
    const translator = createTranslator(language);
    expect(translator.number(1234567)).toBe(number);
    expect(translator.number(45)).toBe('45');
    expect(translator.date(26_449)).toBe(date);
    expect(translator.duration(245_000)).toBe('4:05');
  });
});

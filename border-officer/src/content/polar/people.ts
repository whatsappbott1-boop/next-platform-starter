import type { ArchetypeDef, CaseItem, StoryDef, Value, ValueExpr } from '@/engine';

import { archetypes as knownTypes } from '../archetypes';
import { seals } from '../world';

const type = (id: string, minDay: number, purposes: readonly string[], items: readonly string[], look: ArchetypeDef['look']): ArchetypeDef => ({
  id,
  minDay,
  purposes,
  items,
  greetings: Array.from({ length: 5 }, (_, index) => `say.hello.${id}.${index + 1}`),
  look,
});

/** Somebody from the first airport, packed for the cold. */
const returning = (id: string, minDay: number, items: readonly string[]): ArchetypeDef[] =>
  knownTypes.filter((entry) => entry.id === id).map((entry) => ({ ...entry, minDay, items }));

/** Eight new types and four who travel everywhere. As always, a type has no say in guilt. */
export const archetypes: readonly ArchetypeDef[] = [
  type('ice_fisher', 1, ['holiday', 'competition'],
    ['thermos', 'book', 'scarf', 'boots', 'mittens', 'teapot', 'chess_set', 'hat'],
    { outfit: 'parka', prop: 'beanie' }),
  type('explorer', 1, ['holiday', 'business'],
    ['sled', 'skis', 'thermos', 'boots', 'book', 'sunglasses', 'mittens', 'chocolate'],
    { outfit: 'parka', prop: 'furhood' }),
  type('skier', 1, ['competition', 'holiday'],
    ['skis', 'boots', 'sunglasses', 'headphones', 'thermos', 'mittens', 'chocolate', 'toothbrush'],
    { outfit: 'snowsuit', prop: 'skigoggles' }),
  type('sculptor', 1, ['competition', 'performance'],
    ['teapot', 'book', 'headphones', 'mittens', 'scarf', 'thermos', 'hat', 'toothbrush'],
    { outfit: 'overalls', prop: 'earmuffs' }),
  type('musher', 1, ['competition', 'family'],
    ['sled', 'boots', 'thermos', 'scarf', 'mittens', 'book', 'ukulele', 'chocolate'],
    { outfit: 'parka', prop: 'headband' }),
  type('aurora_hunter', 1, ['holiday', 'study'],
    ['laptop', 'headphones', 'thermos', 'sunglasses', 'book', 'scarf', 'chocolate', 'teddy'],
    { outfit: 'snowsuit', prop: 'beanie' }),
  type('igloo_architect', 2, ['business', 'study'],
    ['laptop', 'book', 'teapot', 'thermos', 'chess_set', 'scarf', 'snow_globe', 'toothbrush'],
    { outfit: 'suit', prop: 'earmuffs' }),
  type('penguin_counter', 3, ['study', 'business'],
    ['book', 'laptop', 'thermos', 'boots', 'teddy', 'mittens', 'chocolate', 'toothbrush'],
    { outfit: 'labcoat', prop: 'furhood' }),
  ...returning('scientist', 1, ['laptop', 'book', 'teapot', 'thermos', 'chess_set', 'toothbrush', 'scarf', 'snow_globe']),
  ...returning('student', 1, ['laptop', 'book', 'headphones', 'scarf', 'boots', 'chocolate', 'toothbrush', 'mittens']),
  ...returning('chef', 2, ['teapot', 'book', 'thermos', 'boots', 'chocolate', 'mittens', 'toothbrush', 'scarf']),
  ...returning('influencer', 5, ['sunglasses', 'hat', 'laptop', 'skis', 'boots', 'scarf', 'teddy', 'sled']),
];

const packed = (itemId: string, qty = 1): CaseItem => ({ itemId, qty, hidden: false });
const stashed = (itemId: string): CaseItem => ({ itemId, qty: 1, hidden: true });
const is = (value: Value): ValueExpr => ({ value });

interface Script {
  readonly id: string;
  readonly archetype: string;
  readonly name: string;
  readonly country: keyof typeof seals;
  readonly from?: keyof typeof seals;
  readonly validFor: number;
  readonly purpose: string;
  readonly stay: number;
  readonly permitted?: readonly string[];
  readonly items: readonly CaseItem[];
  readonly contents: 'admit' | 'deny';
  readonly mood: number;
  readonly look: StoryDef['look'];
  readonly breaks: readonly string[];
}

const story = (script: Script): StoryDef => ({
  id: script.id,
  archetype: script.archetype,
  name: script.name,
  look: script.look,
  mood: script.mood,
  greeting: `story.${script.id}.hello`,
  moodLine: `story.${script.id}.nerves`,
  documents: {
    passport: {
      name: is(script.name),
      country: is(script.country),
      expiry: { sum: [{ world: 'today' }, { value: script.validFor }] },
      seal: is(seals[script.country]),
    },
    ticket: {
      name: is(script.name),
      from: is(script.from ?? script.country),
      pieces: is(script.items.reduce((sum, { qty }) => sum + qty, 0)),
    },
    form: { purpose: is(script.purpose), stay: is(script.stay) },
    ...(script.permitted ? { permit: { items: is(script.permitted) } } : {}),
  },
  items: script.items,
  answers: {
    origin: { claim: is(script.from ?? script.country), line: `story.${script.id}.origin` },
    purpose: { claim: is(script.purpose), line: `story.${script.id}.purpose` },
    stay: { claim: is(script.stay), line: `story.${script.id}.stay` },
    contents: { claim: is(script.contents), line: `story.${script.id}.contents` },
  },
  breaks: script.breaks,
});

/** Four special travelers. The first is lost, the second is a penguin, and the last wants a beach. */
export const stories: readonly StoryDef[] = [
  story({
    id: 'lost_captain',
    archetype: 'explorer',
    name: 'Fitz Lavanto',
    country: 'brindolia',
    from: 'quillonia',
    // One day more than it has to be.
    validFor: 31,
    purpose: 'competition',
    stay: 12,
    items: [packed('sled'), packed('parka'), packed('thermos', 2), packed('book')],
    contents: 'deny',
    mood: 1,
    look: { outfit: 'parka', prop: 'moustache' },
    breaks: [],
  }),
  story({
    id: 'tuxedo',
    archetype: 'penguin_counter',
    name: 'Pim Mumbrell',
    country: 'tavaluna',
    validFor: 800,
    purpose: 'family',
    stay: 10,
    items: [packed('scarf'), packed('sunglasses'), packed('chess_set')],
    contents: 'deny',
    mood: 1,
    look: { outfit: 'penguin', prop: 'beak' },
    breaks: ['no_coat'],
  }),
  story({
    id: 'professor',
    archetype: 'scientist',
    name: 'Novi Quillby',
    country: 'zephyria',
    validFor: 500,
    purpose: 'study',
    stay: 9,
    permitted: ['ice_core'],
    items: [packed('ice_core'), packed('meteorite'), packed('snowsuit'), packed('book', 2)],
    contents: 'admit',
    mood: 2,
    look: { outfit: 'labcoat', prop: 'goggles' },
    breaks: ['samples'],
  }),
  story({
    id: 'salt_baron',
    archetype: 'igloo_architect',
    name: 'Tildo Zorvane',
    country: 'vexmoor',
    validFor: 1200,
    purpose: 'business',
    stay: 3,
    items: [packed('poncho'), packed('sunglasses', 2), packed('hat'), stashed('salt_sack')],
    contents: 'deny',
    mood: 0,
    look: { outfit: 'floral', prop: 'sunhat' },
    breaks: ['hidden_compartment', 'melting', 'denied_bag'],
  }),
];

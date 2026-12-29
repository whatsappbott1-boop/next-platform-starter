import type { Career, CaseItem, Companion, StoryDef, Value, ValueExpr } from '@/engine';

import { seals } from './world';

const packed = (itemId: string, qty = 1): CaseItem => ({ itemId, qty, hidden: false });
const stashed = (itemId: string): CaseItem => ({ itemId, qty: 1, hidden: true });
const is = (value: Value): ValueExpr => ({ value });
const inDays = (days: number): ValueExpr => ({ sum: [{ world: 'today' }, { value: days }] });

interface Script {
  readonly id: string;
  readonly sequelOf?: string;
  readonly archetype: string;
  readonly name: string;
  readonly formName?: string;
  readonly companion?: Companion;
  readonly country: keyof typeof seals;
  readonly validFor: number;
  readonly purpose: string;
  readonly stay: number;
  readonly declared?: readonly string[];
  readonly certified?: readonly string[];
  readonly items: readonly CaseItem[];
  readonly contents: 'admit' | 'deny';
  readonly mood: number;
  readonly look: StoryDef['look'];
  readonly breaks: readonly string[];
}

const story = (script: Script): StoryDef => ({
  id: script.id,
  ...(script.sequelOf
    ? {
        sequel: {
          of: script.sequelOf,
          good: `story.${script.id}.hello.good`,
          bad: `story.${script.id}.hello.bad`,
        },
      }
    : {}),
  ...(script.companion ? { companion: script.companion } : {}),
  archetype: script.archetype,
  name: script.name,
  look: script.look,
  mood: script.mood,
  greeting: `story.${script.id}.hello${script.sequelOf ? '.bad' : ''}`,
  moodLine: `story.${script.id}.nerves`,
  documents: {
    passport: {
      name: is(script.name),
      country: is(script.country),
      expiry: inDays(script.validFor),
      seal: is(seals[script.country]),
    },
    form: {
      name: is(script.formName ?? script.name),
      ...(script.companion ? { companion: is(script.companion.name) } : {}),
      purpose: is(script.purpose),
      stay: is(script.stay),
      declared: is(script.declared ?? []),
    },
    ...(script.companion
      ? {
          companion: {
            name: is(script.companion.name),
            country: is(script.country),
            expiry: inDays(script.validFor),
            seal: is(seals[script.country]),
          },
        }
      : {}),
    ...(script.certified ? { health: { items: is(script.certified) } } : {}),
  },
  items: script.items,
  answers: {
    origin: { claim: is(script.country), line: `story.${script.id}.origin` },
    purpose: { claim: is(script.purpose), line: `story.${script.id}.purpose` },
    stay: { claim: is(script.stay), line: `story.${script.id}.stay` },
    contents: { claim: is(script.contents), line: `story.${script.id}.contents` },
    ...(script.companion ? { companion: { claim: is(script.stay), line: `story.${script.id}.companion` } } : {}),
  },
  breaks: script.breaks,
});

/** The first two people of day one. They teach the desk by being played. */
export const lessons: readonly StoryDef[] = [
  story({
    id: 'lesson_bag',
    archetype: 'gamer',
    name: 'Bibo Trumble',
    country: 'pomparel',
    validFor: 700,
    purpose: 'holiday',
    stay: 6,
    items: [packed('tshirt'), packed('fireworks'), packed('headphones')],
    contents: 'admit',
    mood: 1,
    look: { outfit: 'hoodie', prop: 'headphones' },
    breaks: ['prohibited'],
  }),
  story({
    id: 'lesson_nerves',
    archetype: 'scientist',
    name: 'Orli Pepperdot',
    country: 'tavaluna',
    validFor: 420,
    purpose: 'study',
    stay: 12,
    items: [packed('book'), packed('teapot'), packed('umbrella')],
    contents: 'deny',
    mood: 3,
    look: { outfit: 'labcoat', prop: 'goggles' },
    breaks: [],
  }),
];

/** Five special travellers. Their mail arrives the morning after (see `story.*.good|bad`). */
export const specials: readonly StoryDef[] = [
  story({
    id: 'diva',
    archetype: 'musician',
    name: 'Zuzi Fandazo',
    country: 'lumora',
    validFor: 900,
    purpose: 'performance',
    stay: 5,
    items: [packed('tiara'), packed('hair_dryer', 2), packed('sunglasses', 3), packed('chocolate')],
    contents: 'admit',
    mood: 0,
    look: { outfit: 'gown', prop: 'star' },
    breaks: ['undeclared_value'],
  }),
  story({
    id: 'granny',
    archetype: 'cruiser',
    name: 'Pepi Crumpley',
    country: 'brindolia',
    validFor: 300,
    purpose: 'family',
    stay: 10,
    items: [packed('cheese'), packed('teddy'), packed('teapot'), packed('hat')],
    contents: 'admit',
    mood: 0,
    look: { outfit: 'floral', prop: 'bun' },
    breaks: ['fresh_food'],
  }),
  story({
    id: 'inspector',
    archetype: 'executive',
    name: 'Wim Snorrick',
    country: 'quillonia',
    validFor: 4,
    purpose: 'holiday',
    stay: 7,
    declared: ['watch'],
    items: [packed('watch'), packed('sunglasses'), packed('hat', 2), packed('umbrella'), packed('book')],
    contents: 'deny',
    mood: 3,
    look: { outfit: 'trench', prop: 'moustache' },
    breaks: [],
  }),
  story({
    id: 'magician',
    archetype: 'musician',
    name: 'Rolo Nimbuster',
    country: 'zephyria',
    validFor: 1200,
    purpose: 'performance',
    stay: 3,
    certified: ['rabbit'],
    items: [packed('rabbit'), packed('hat', 3), packed('umbrella'), packed('chess_set')],
    contents: 'deny',
    mood: 2,
    look: { outfit: 'cape', prop: 'tophat' },
    breaks: [],
  }),
  story({
    id: 'shadow',
    archetype: 'collector',
    name: 'Vesper Umbersol',
    country: 'vexmoor',
    validFor: 1500,
    purpose: 'business',
    stay: 2,
    declared: ['vase'],
    items: [packed('vase'), packed('laptop'), packed('book'), packed('toothbrush'), stashed('gold_bar')],
    contents: 'deny',
    mood: 0,
    look: { outfit: 'suit', prop: 'fedora' },
    breaks: ['hidden_compartment', 'undeclared_value', 'denied_bag'],
  }),
];

/** Their second visits, in overtime. The greeting remembers how the first one ended. */
export const sequels: readonly StoryDef[] = [
  // This time the crown is on the form. The necklace is not.
  story({
    id: 'diva_again',
    sequelOf: 'diva',
    archetype: 'musician',
    name: 'Zuzi Fandazo',
    country: 'lumora',
    validFor: 880,
    purpose: 'performance',
    stay: 4,
    declared: ['tiara'],
    items: [packed('tiara'), packed('necklace'), packed('hair_dryer'), packed('sunglasses', 3)],
    contents: 'admit',
    mood: 0,
    look: { outfit: 'gown', prop: 'star' },
    breaks: ['undeclared_value'],
  }),
  // She has learned: chocolate instead of cheese.
  story({
    id: 'granny_again',
    sequelOf: 'granny',
    archetype: 'cruiser',
    name: 'Pepi Crumpley',
    country: 'brindolia',
    validFor: 280,
    purpose: 'family',
    stay: 14,
    items: [packed('chocolate', 3), packed('teddy'), packed('teapot'), packed('hat')],
    contents: 'admit',
    mood: 1,
    look: { outfit: 'floral', prop: 'bun' },
    breaks: [],
  }),
  // Not the inspector at all, just his moustache.
  story({
    id: 'inspector_again',
    sequelOf: 'inspector',
    archetype: 'executive',
    name: 'Fitz Mumbrell',
    formName: 'Wim Snorrick',
    country: 'quillonia',
    validFor: 510,
    purpose: 'business',
    stay: 3,
    items: [packed('book'), packed('umbrella'), packed('toothbrush'), packed('sunglasses')],
    contents: 'deny',
    mood: 0,
    look: { outfit: 'trench', prop: 'moustache' },
    breaks: ['name_mismatch'],
  }),
  // The rabbit has its papers. The parrot does not.
  story({
    id: 'magician_again',
    sequelOf: 'magician',
    archetype: 'musician',
    name: 'Rolo Nimbuster',
    country: 'zephyria',
    validFor: 1180,
    purpose: 'performance',
    stay: 3,
    certified: ['rabbit'],
    items: [packed('rabbit'), packed('parrot'), packed('hat', 3), packed('umbrella')],
    contents: 'admit',
    mood: 2,
    look: { outfit: 'cape', prop: 'tophat' },
    breaks: ['living_things'],
  }),
  // Out on good behaviour, honest for the first time, and terrified.
  story({
    id: 'shadow_again',
    sequelOf: 'shadow',
    archetype: 'collector',
    name: 'Vesper Umbersol',
    country: 'vexmoor',
    validFor: 1490,
    purpose: 'family',
    stay: 7,
    declared: ['gold_bar'],
    items: [packed('gold_bar'), packed('book'), packed('toothbrush'), packed('teddy')],
    contents: 'deny',
    mood: 3,
    look: { outfit: 'suit', prop: 'fedora' },
    breaks: [],
  }),
];

/** Day 30. The golden stamp is gone, and all the old friends fly on the same day. */
export const finales: readonly StoryDef[] = [
  // She brings her grandson. Two passports, one bag, no cheese.
  story({
    id: 'granny_finale',
    sequelOf: 'granny',
    archetype: 'cruiser',
    name: 'Pepi Crumpley',
    companion: { name: 'Tildo Crumpley', look: { outfit: 'hoodie', prop: 'backpack' }, lookSeed: 0x3a91 },
    country: 'brindolia',
    validFor: 260,
    purpose: 'holiday',
    stay: 7,
    items: [packed('chocolate', 2), packed('teddy'), packed('teapot'), packed('sunglasses', 2)],
    contents: 'admit',
    mood: 0,
    look: { outfit: 'floral', prop: 'bun' },
    breaks: [],
  }),
  // All jewels are on the form at last. Four hair dryers are one too many.
  story({
    id: 'diva_finale',
    sequelOf: 'diva',
    archetype: 'musician',
    name: 'Zuzi Fandazo',
    country: 'lumora',
    validFor: 850,
    purpose: 'performance',
    stay: 6,
    declared: ['tiara', 'necklace'],
    items: [packed('tiara'), packed('necklace'), packed('hair_dryer', 4), packed('sunglasses', 3)],
    contents: 'admit',
    mood: 1,
    look: { outfit: 'gown', prop: 'star' },
    breaks: ['bulk_goods'],
  }),
  // The secret of the trick is a false bottom. The rule does not care about secrets.
  story({
    id: 'magician_finale',
    sequelOf: 'magician',
    archetype: 'musician',
    name: 'Rolo Nimbuster',
    country: 'zephyria',
    validFor: 1160,
    purpose: 'performance',
    stay: 3,
    certified: ['rabbit'],
    items: [packed('rabbit'), packed('hat', 2), packed('umbrella'), stashed('chess_set')],
    contents: 'admit',
    mood: 2,
    look: { outfit: 'cape', prop: 'tophat' },
    breaks: ['hidden_compartment'],
  }),
  // The real one this time. He checks everybody's passport except his own.
  story({
    id: 'inspector_finale',
    sequelOf: 'inspector',
    archetype: 'executive',
    name: 'Wim Snorrick',
    country: 'quillonia',
    validFor: -2,
    purpose: 'business',
    stay: 4,
    declared: ['watch'],
    items: [packed('watch'), packed('book', 2), packed('umbrella'), packed('toothbrush')],
    contents: 'deny',
    mood: 0,
    look: { outfit: 'trench', prop: 'moustache' },
    breaks: ['expired_passport'],
  }),
  // An honest man with a hint: he knows that kind of bag.
  story({
    id: 'shadow_finale',
    sequelOf: 'shadow',
    archetype: 'collector',
    name: 'Vesper Umbersol',
    country: 'vexmoor',
    validFor: 1480,
    purpose: 'family',
    stay: 5,
    items: [packed('book', 3), packed('teapot'), packed('toothbrush'), packed('umbrella')],
    contents: 'deny',
    mood: 3,
    look: { outfit: 'suit', prop: 'fedora' },
    breaks: [],
  }),
  // The chief's guest.
  story({
    id: 'courier',
    archetype: 'executive',
    name: 'Dodo Gondello',
    country: 'marzipania',
    validFor: 640,
    purpose: 'business',
    stay: 2,
    items: [packed('book'), packed('tshirt'), packed('sunglasses'), packed('toothbrush'), stashed('golden_stamp')],
    contents: 'deny',
    mood: 1,
    look: { outfit: 'suit', prop: 'sunglasses' },
    breaks: ['hidden_compartment', 'denied_bag'],
  }),
];

export type EndingId = 'best' | 'good' | 'bad';

/** How the finale ended. Texts: `ending.<id>.title|text`. */
export function endingOf({ stories, orders }: Pick<Career, 'stories' | 'orders'>): EndingId {
  if (!stories['courier']) return 'bad';
  return Object.values(orders).includes('obeyed') ? 'good' : 'best';
}

/** The first two people of the tutorial. They never come back and leave nothing behind. */
export function isLesson(storyId: string): boolean {
  return lessons.some(({ id }) => id === storyId);
}

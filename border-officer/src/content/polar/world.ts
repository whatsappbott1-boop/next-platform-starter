import type { ContentPack, DocumentDef, ItemDef } from '@/engine';

import { items as knownItems, type Material } from '../items';
import { pools as homePools } from '../world';

const DAY_MS = 86_400_000;
const today = Date.UTC(2042, 11, 1) / DAY_MS;

/** Winter at the pole. `limit` is the first day on which a passport may end. */
export const world: ContentPack['world'] = {
  today: { base: today, perDay: 1 },
  limit: { base: today + 30, perDay: 1 },
};

export const pools: ContentPack['pools'] = homePools;

export const documents: readonly DocumentDef[] = [
  {
    id: 'passport',
    fields: [
      { id: 'name', format: 'text' },
      { id: 'country', format: 'key' },
      { id: 'expiry', format: 'date' },
      { id: 'seal', format: 'seal' },
    ],
  },
  {
    id: 'ticket',
    fields: [
      { id: 'name', format: 'text' },
      { id: 'from', format: 'key', words: 'country' },
      { id: 'pieces', format: 'pieces' },
    ],
  },
  {
    id: 'form',
    fields: [
      { id: 'purpose', format: 'key' },
      { id: 'stay', format: 'days' },
    ],
  },
  { id: 'permit', fields: [{ id: 'items', format: 'items' }] },
  { id: 'health', fields: [{ id: 'items', format: 'items' }] },
];

export const baseline: ContentPack['baseline'] = {
  vars: [
    ['firstName', { pick: 'firstNames' }],
    ['lastName', { pick: 'lastNames' }],
    ['name', { join: [{ var: 'firstName' }, { var: 'lastName' }] }],
    ['country', { pick: 'countries' }],
    ['purpose', { pick: 'archetypePurposes' }],
    ['stay', { int: [2, 12] }],
  ],
  nameVar: 'name',
  documents: {
    passport: {
      name: { var: 'name' },
      country: { var: 'country' },
      expiry: { sum: [{ world: 'limit' }, { int: [40, 2400] }] },
      seal: { lookup: 'seals', key: { var: 'country' } },
    },
    ticket: { name: { var: 'name' }, from: { var: 'country' } },
    form: { purpose: { var: 'purpose' }, stay: { var: 'stay' } },
  },
  answers: {
    origin: { var: 'country' },
    purpose: { var: 'purpose' },
    stay: { var: 'stay' },
    contents: { value: 'deny' },
  },
  packs: ['warm'],
  // The airline counts what is in the bag, whatever it is.
  afterPacking: { ticket: { pieces: { pieces: true } } },
  safeTag: 'everyday',
};

const item = (id: string, tag: string, material: Material, value: number): ItemDef => ({ id, tags: [tag], material, value });

/** Useful at the pole as well. */
const brought = [
  'book', 'headphones', 'laptop', 'teddy', 'chocolate', 'toothbrush', 'teapot', 'chess_set', 'ukulele', 'sunglasses', 'hat', 'snow_globe',
];

export const items: readonly ItemDef[] = [
  ...knownItems.filter(({ id }) => brought.includes(id)),
  item('scarf', 'everyday', 'organic', 18),
  item('boots', 'everyday', 'organic', 95),
  item('skis', 'everyday', 'plastic', 260),
  item('sled', 'everyday', 'organic', 120),
  item('thermos', 'everyday', 'metal', 25),
  item('mittens', 'everyday', 'organic', 14),
  // One of these has to be in every bag
  item('parka', 'warm', 'organic', 240),
  item('poncho', 'warm', 'organic', 85),
  item('snowsuit', 'warm', 'plastic', 310),
  // Bad for a runway made of ice
  item('salt_sack', 'hot', 'organic', 12),
  item('heat_lamp', 'hot', 'metal', 65),
  item('blowtorch', 'hot', 'metal', 55),
  item('flare', 'hot', 'plastic', 20),
  // Samples
  item('ice_core', 'sample', 'organic', 900),
  item('fossil', 'sample', 'organic', 1400),
  item('meteorite', 'sample', 'metal', 5200),
  item('snow_jar', 'sample', 'plastic', 3),
  // Living things
  item('penguin', 'living', 'organic', 600),
  item('husky', 'living', 'organic', 450),
  item('arctic_fox', 'living', 'organic', 700),
  item('seal_pup', 'living', 'organic', 800),
];

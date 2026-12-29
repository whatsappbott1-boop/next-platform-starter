import type { ContentPack, DocumentDef } from '@/engine';

const DAY_MS = 86_400_000;

/** Dates are whole days since 1970. The story starts on 1 June 2042. */
export const world: ContentPack['world'] = {
  today: { base: Date.UTC(2042, 5, 1) / DAY_MS, perDay: 1 },
};

/** Official seal of each country. All countries are invented. */
export const seals = {
  lumora: 'sun',
  brindolia: 'leaf',
  quillonia: 'feather',
  tavaluna: 'moon',
  zephyria: 'wave',
  pomparel: 'star',
  vexmoor: 'key',
  marzipania: 'anchor',
} as const;

export type SealId = (typeof seals)[keyof typeof seals];

export const pools: ContentPack['pools'] = {
  countries: Object.keys(seals),
  seals: Object.values(seals),
  purposes: ['holiday', 'business', 'study', 'family', 'performance', 'competition'],
  firstNames: [
    'Pim', 'Zuzi', 'Miro', 'Tildo', 'Novi', 'Fitz', 'Lumi', 'Ozzo', 'Kiki', 'Rolo',
    'Vesper', 'Juno', 'Tavi', 'Nilo', 'Bibo', 'Wim', 'Orli', 'Pepi', 'Dodo', 'Fenn',
  ],
  lastNames: [
    'Kettlewick', 'Vantel', 'Lavanto', 'Mumbrell', 'Pockett', 'Zorvane', 'Quillby', 'Fandazo', 'Trumble', 'Snorrick',
    'Tamburel', 'Winkleby', 'Pepperdot', 'Marzello', 'Hopscott', 'Ravelle', 'Nimbuster', 'Crumpley', 'Gondello', 'Umbersol',
  ],
};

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
    id: 'form',
    fields: [
      { id: 'name', format: 'text' },
      { id: 'companion', format: 'text' },
      { id: 'purpose', format: 'key' },
      { id: 'stay', format: 'days' },
      { id: 'declared', format: 'items' },
    ],
  },
  {
    id: 'companion',
    fields: [
      { id: 'name', format: 'text' },
      { id: 'country', format: 'key' },
      { id: 'expiry', format: 'date' },
      { id: 'seal', format: 'seal' },
    ],
  },
  { id: 'prescription', fields: [{ id: 'items', format: 'items' }] },
  { id: 'health', fields: [{ id: 'items', format: 'items' }] },
];

export const baseline: ContentPack['baseline'] = {
  vars: [
    ['firstName', { pick: 'firstNames' }],
    ['lastName', { pick: 'lastNames' }],
    ['name', { join: [{ var: 'firstName' }, { var: 'lastName' }] }],
    ['country', { pick: 'countries' }],
    ['purpose', { pick: 'archetypePurposes' }],
    ['stay', { int: [3, 20] }],
  ],
  nameVar: 'name',
  documents: {
    passport: {
      name: { var: 'name' },
      country: { var: 'country' },
      expiry: { sum: [{ world: 'today' }, { int: [60, 2400] }] },
      seal: { lookup: 'seals', key: { var: 'country' } },
    },
    form: {
      name: { var: 'name' },
      purpose: { var: 'purpose' },
      stay: { var: 'stay' },
      declared: { value: [] },
    },
  },
  answers: {
    origin: { var: 'country' },
    purpose: { var: 'purpose' },
    stay: { var: 'stay' },
    contents: { value: 'deny' },
  },
  safeTag: 'everyday',
};

/** Families arrive together: one bag and one form, but two passports and two mouths. */
export const company: ContentPack['company'] = {
  fromDay: 10,
  chance: 0.15,
  vars: [
    ['companionFirst', { pickOther: 'firstNames', than: { var: 'firstName' } }],
    ['companionName', { join: [{ var: 'companionFirst' }, { var: 'lastName' }] }],
  ],
  nameVar: 'companionName',
  documents: {
    companion: {
      name: { var: 'companionName' },
      country: { var: 'country' },
      expiry: { sum: [{ world: 'today' }, { int: [60, 2400] }] },
      seal: { lookup: 'seals', key: { var: 'country' } },
    },
    form: { companion: { var: 'companionName' } },
  },
  answers: { companion: { field: { doc: 'form', field: 'stay' } } },
};

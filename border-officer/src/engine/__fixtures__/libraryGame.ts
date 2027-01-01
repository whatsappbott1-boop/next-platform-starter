import type { ContentPack } from '../types';

/**
 * A tiny second game: a librarian checks returned books. It proves that the engine carries
 * no airport knowledge. It is also a good starting point for a new game.
 */
export const libraryGame: ContentPack = {
  id: 'library',
  version: 1,
  decisions: [
    { id: 'thank', severity: 0 },
    { id: 'charge', severity: 1 },
    { id: 'ban', severity: 2 },
  ],
  documents: [{ id: 'card', fields: [{ id: 'reader', format: 'text' }, { id: 'due', format: 'date' }] }],
  items: [
    { id: 'novel', tags: ['clean'], material: 'paper', value: 1, remarks: ['I read it in the bath.'] },
    { id: 'atlas', tags: ['clean'], material: 'paper', value: 1, remarks: ['I read it in the bath.'] },
    { id: 'soggy_novel', tags: ['damaged'], material: 'paper', value: 0, remarks: ['I read it in the bath.'] },
  ],
  questions: [
    { id: 'condition', lines: { fine: ['Spotless!'], damaged: ['The dog was thirsty.'] } },
    { id: 'mood', lines: {} },
  ],
  rules: [
    {
      id: 'late',
      decision: 'charge',
      tags: [],
      station: 'card',
      brokenWhen: { compare: [{ doc: 'card', field: 'due' }, 'lt', { world: 'today' }] },
    },
    {
      id: 'lied_about_damage',
      decision: 'ban',
      tags: ['lie'],
      station: 'talk',
      brokenWhen: {
        all: [{ hasItem: { tag: 'damaged' } }, { compare: [{ answer: 'condition' }, 'eq', { value: 'fine' }] }],
      },
    },
  ],
  archetypes: [
    { id: 'reader', minDay: 1, purposes: [], items: ['novel', 'atlas'], greetings: ['Hello'], look: {} },
  ],
  scenarios: [
    {
      id: 'overdue', kind: 'violation', about: 'late', breaks: ['late'], needs: ['late'], unless: [],
      group: 'due', minDay: 1, weight: 1,
      ops: [{ setField: { doc: 'card', field: 'due' }, to: { sum: [{ world: 'today' }, { value: -3 }] } }],
    },
    {
      id: 'denied_damage', kind: 'violation', about: 'lied_about_damage', breaks: ['lied_about_damage'],
      needs: ['lied_about_damage'], unless: [], group: 'damage', minDay: 1, weight: 1,
      ops: [{ addItem: 'damaged' }, { setAnswer: 'condition', to: { value: 'fine' } }],
    },
    {
      id: 'honest_damage', kind: 'decoy', about: 'lied_about_damage', breaks: [], needs: [], unless: [],
      group: 'damage', minDay: 1, weight: 1,
      ops: [{ addItem: 'damaged' }, { setAnswer: 'condition', to: { value: 'damaged' } }],
    },
  ],
  stories: [],
  days: [
    { day: 1, newRule: 'late', guilty: [2, 2], itemCount: [1, 2], comboChance: 0, fixed: [] },
    { day: 2, newRule: 'lied_about_damage', guilty: [2, 3], itemCount: [1, 2], comboChance: 0.5, fixed: [] },
  ],
  afterLastDay: { guilty: [2, 3], itemCount: [1, 2], comboChance: 0.5 },
  circulars: [{ id: 'fine_free_friday', suspends: ['late'] }],
  visits: [],
  decorations: [],
  upgrades: [],
  economy: {
    casesPerShift: 5,
    startMoney: 0,
    startReputation: 10,
    maxReputation: 10,
    minShiftReputation: 5,
    correct: { money: 1, reputation: 1 },
    veteran: { fromDay: 99, reputation: 1 },
    trust: { from: 99, rate: 0 },
    wrong: {
      accusedInnocent: { money: 0, reputation: -3 },
      missed: { money: 0, reputation: -2 },
      wrongSanction: { money: 0, reputation: -1 },
    },
    speed: { bonus: 0, fullUntilMs: 0, zeroAtMs: 1 },
    streak: { from: 99, step: 0, max: 0 },
    offers: { firstDay: 99, secondChancesPerShift: 0, hintsPerCase: 0 },
  },
  difficulties: [{ id: 'normal', penalty: 1, pay: 1, time: 1, hintsPerShift: 0 }],
  daily: { day: 2, guilty: [1, 3], itemCount: [1, 2], comboChance: 0, pay: 1 },
  company: null,
  pressing: {
    fromDay: 2,
    caught: { money: 1, reputation: 0 },
    offended: { money: 0, reputation: -1 },
    slips: { condition: ['Fine, it was the dog.'] },
    honest: ['Of course I am sure.'],
  },
  reactions: {
    right: { thank: ['You are welcome.'], charge: ['Fair enough.'], ban: ['I shall buy my own books.'] },
    wronged: ['I never fold a page!'],
    slipped: ['Ha.'],
    lenient: ['That is all?'],
    harsh: ['For one drop?'],
  },
  remarks: { many: { from: 3, lines: ['It was a long weekend.'] }, hidden: ['How did that get there?'] },
  events: { chance: 0, list: [] },
  orders: { list: [], obeyed: { money: 0, reputation: 0 }, refused: { money: 0, reputation: 0 } },
  paints: [
    { id: 'white', part: 'wall', color: '#FFFFFF', cost: 0 },
    { id: 'wood', part: 'floor', color: '#AA7744', cost: 0 },
  ],
  finale: null,
  news: [],
  mood: { innocent: [1], guilty: [1], question: 'mood', calmLines: ['Fine.'], nervousLines: ['Eek.'] },
  tells: { firstDay: 1, lying: 0.6, honest: 0.2, lies: { condition: { ruleBroken: 'lie' } }, lines: ['whistled'] },
  guide: [],
  pools: { readers: ['Ada', 'Ben'] },
  tables: {},
  world: { today: { base: 100, perDay: 1 } },
  baseline: {
    vars: [['reader', { pick: 'readers' }]],
    nameVar: 'reader',
    documents: { card: { reader: { var: 'reader' }, due: { sum: [{ world: 'today' }, { int: [1, 9] }] } } },
    answers: { condition: { value: 'fine' } },
    safeTag: 'clean',
  },
  deception: { ruleBroken: 'lie' },
};

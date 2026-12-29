import type { ContentPack, DayDef } from '@/engine';

const day = (
  number: number,
  newRule: string | null,
  guilty: DayDef['guilty'],
  itemCount: DayDef['itemCount'],
  comboChance: number,
  ...fixed: DayDef['fixed'][number][]
): DayDef => ({ day: number, newRule, guilty, itemCount, comboChance, fixed });

/** One warm thing is packed on top of `itemCount`. */
export const days: readonly DayDef[] = [
  day(1, 'melting', [3, 4], [2, 3], 0),
  day(2, 'no_coat', [4, 4], [2, 3], 0),
  day(3, 'story_mismatch', [4, 5], [2, 3], 0),
  day(4, 'short_validity', [4, 4], [2, 3], 0.1, { slot: 5, story: 'lost_captain' }),
  day(5, 'long_stay', [4, 5], [2, 3], 0.15),
  day(6, 'samples', [4, 5], [2, 3], 0.2),
  day(7, 'denied_bag', [4, 5], [3, 3], 0.2),
  day(8, null, [4, 5], [3, 4], 0.25, { slot: 6, story: 'tuxedo' }),
  day(9, 'name_mismatch', [4, 5], [3, 4], 0.25),
  day(10, 'living_things', [4, 5], [3, 4], 0.25),
  day(11, 'pieces', [4, 5], [3, 4], 0.25),
  day(12, 'forged_seal', [4, 5], [3, 4], 0.3, { slot: 5, story: 'professor' }),
  day(13, 'hidden_compartment', [4, 5], [3, 4], 0.3),
  day(14, null, [5, 5], [3, 4], 0.4),
  day(15, null, [4, 5], [3, 4], 0.4, { slot: 7, story: 'salt_baron' }),
];

export const afterLastDay: ContentPack['afterLastDay'] = { guilty: [4, 6], itemCount: [3, 4], comboChance: 0.4 };

export const circulars: ContentPack['circulars'] = [
  { id: 'aurora_night', pay: 1.5 },
  { id: 'spare_coats', suspends: ['no_coat'] },
  { id: 'penguin_parade', suspends: ['living_things'] },
  { id: 'science_week', suspends: ['samples'] },
  { id: 'polar_night', suspends: ['long_stay'] },
  { id: 'sled_race', focus: 'name_mismatch' },
  { id: 'double_igloo', focus: 'hidden_compartment' },
  { id: 'beach_fans', focus: 'melting', pay: 1.25 },
  { id: 'snow_day', guilty: [2, 3] },
];

export const news: ContentPack['news'] = [{ day: 1, id: 'arrival' }];

export const events: ContentPack['events'] = {
  chance: 0.5,
  list: [
    {
      id: 'frozen_xray',
      span: 2,
      fromDay: 4,
      suspends: ['melting', 'no_coat', 'samples', 'denied_bag', 'living_things', 'pieces', 'hidden_compartment'],
      hides: { bag: true },
    },
    { id: 'form_nest', span: 1, fromDay: 5, suspends: ['story_mismatch', 'long_stay'], hides: { document: 'form' } },
    { id: 'rush', span: 2, fromDay: 4, suspends: [], hides: {}, speed: 2 },
    { id: 'visitors', span: 1, fromDay: 4, suspends: [], hides: {}, stakes: 2 },
  ],
};

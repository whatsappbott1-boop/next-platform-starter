import type { ContentPack, DayDef } from '@/engine';

const day = (
  number: number,
  newRule: string | null,
  guilty: DayDef['guilty'],
  itemCount: DayDef['itemCount'],
  comboChance: number,
  ...fixed: DayDef['fixed'][number][]
): DayDef => ({ day: number, newRule, guilty, itemCount, comboChance, fixed });

export const days: readonly DayDef[] = [
  day(1, 'prohibited', [3, 3], [3, 3], 0, { slot: 0, story: 'lesson_bag' }, { slot: 1, story: 'lesson_nerves' }),
  day(2, 'expired_passport', [4, 4], [3, 3], 0),
  day(3, 'story_mismatch', [4, 5], [3, 4], 0),
  day(4, 'undeclared_value', [4, 4], [3, 4], 0.1, { slot: 5, story: 'diva' }),
  day(5, 'name_mismatch', [5, 5], [3, 4], 0.15),
  day(6, 'fresh_food', [4, 4], [3, 4], 0.15, { slot: 4, story: 'granny' }),
  day(7, 'denied_bag', [4, 5], [3, 4], 0.2),
  day(8, null, [4, 5], [3, 5], 0.25, { slot: 6, story: 'inspector' }),
  day(9, 'bulk_goods', [4, 5], [3, 5], 0.25),
  day(10, 'medicine', [4, 5], [3, 5], 0.25),
  day(11, 'forged_seal', [4, 5], [3, 5], 0.25),
  day(12, 'living_things', [4, 5], [3, 5], 0.3, { slot: 5, story: 'magician' }),
  day(13, 'hidden_compartment', [4, 5], [3, 5], 0.3),
  day(14, null, [5, 5], [4, 5], 0.4),
  day(15, null, [4, 5], [4, 5], 0.4, { slot: 7, story: 'shadow' }),
];

/** One order for every day of overtime. Texts: `circular.<id>.title|text`. */
export const circulars: ContentPack['circulars'] = [
  { id: 'cheese_festival', suspends: ['fresh_food'] },
  { id: 'wholesale_week', suspends: ['bulk_goods'] },
  { id: 'pet_show', suspends: ['living_things'] },
  { id: 'jewel_fair', suspends: ['undeclared_value'] },
  { id: 'amnesty', suspends: ['denied_bag'] },
  { id: 'potato_gang', focus: 'forged_seal' },
  { id: 'double_bottom', focus: 'hidden_compartment' },
  { id: 'liars_convention', focus: 'denied_bag' },
  { id: 'twin_congress', focus: 'name_mismatch' },
  { id: 'holiday_rush', pay: 1.5 },
  { id: 'raid', guilty: [6, 7], pay: 1.25 },
  { id: 'quiet_day', guilty: [2, 3] },
];

/** The five special travelers come back in overtime. */
export const visits: ContentPack['visits'] = [
  { day: 17, slot: 4, story: 'diva_again' },
  { day: 19, slot: 2, story: 'granny_again' },
  { day: 21, slot: 5, story: 'inspector_again' },
  { day: 23, slot: 3, story: 'magician_again' },
  { day: 25, slot: 7, story: 'shadow_again' },
];

export const afterLastDay: ContentPack['afterLastDay'] = {
  guilty: [4, 6],
  itemCount: [4, 5],
  comboChance: 0.4,
};

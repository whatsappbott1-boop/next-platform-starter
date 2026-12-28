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
  day(3, 'name_mismatch', [4, 5], [3, 4], 0),
  day(4, 'undeclared_value', [4, 4], [3, 4], 0.1, { slot: 5, story: 'diva' }),
  day(5, 'story_mismatch', [4, 5], [3, 4], 0.15),
  day(6, 'fresh_food', [4, 4], [3, 4], 0.15, { slot: 4, story: 'granny' }),
  day(7, 'forged_seal', [4, 5], [3, 4], 0.2),
  day(8, null, [4, 5], [3, 5], 0.25, { slot: 6, story: 'inspector' }),
  day(9, 'bulk_goods', [4, 5], [3, 5], 0.25),
  day(10, 'medicine', [4, 5], [3, 5], 0.25),
  day(11, 'denied_bag', [4, 5], [3, 5], 0.25),
  day(12, 'living_things', [4, 5], [3, 5], 0.3, { slot: 5, story: 'magician' }),
  day(13, 'hidden_compartment', [4, 5], [3, 5], 0.3),
  day(14, null, [5, 5], [4, 5], 0.4),
  day(15, null, [4, 5], [4, 5], 0.4, { slot: 7, story: 'shadow' }),
];

export const afterLastDay: ContentPack['afterLastDay'] = {
  guilty: [4, 6],
  itemCount: [4, 5],
  comboChance: 0.4,
};

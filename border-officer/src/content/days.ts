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
  { day: 30, slot: 1, story: 'granny_finale' },
  { day: 30, slot: 2, story: 'diva_finale' },
  { day: 30, slot: 4, story: 'magician_finale' },
  { day: 30, slot: 5, story: 'inspector_finale' },
  { day: 30, slot: 6, story: 'shadow_finale' },
  { day: 30, slot: 7, story: 'courier' },
];

/** The day on which everybody comes back at once. Memo: `day.30`. */
export const finale: ContentPack['finale'] = { day: 30, guilty: [1, 1] };

/** What the morning brings: a new tool on the desk, or the road to the finale. Texts: `news.<id>.title|text`. */
export const news: ContentPack['news'] = [
  { day: 5, id: 'pressing' },
  { day: 6, id: 'flight_home' },
  { day: 8, id: 'daily' },
  { day: 10, id: 'company' },
  { day: 12, id: 'seal_riddle' },
  { day: 26, id: 'theft' },
  { day: 27, id: 'list' },
  { day: 28, id: 'trail' },
  { day: 29, id: 'guest' },
];

/** Little disasters. Texts: `event.<id>.title|text|short`. */
export const events: ContentPack['events'] = {
  chance: 0.5,
  list: [
    {
      id: 'blackout',
      span: 2,
      fromDay: 8,
      suspends: ['prohibited', 'undeclared_value', 'fresh_food', 'bulk_goods', 'medicine', 'living_things', 'hidden_compartment', 'denied_bag'],
      hides: { bag: true },
    },
    { id: 'goat', span: 1, fromDay: 9, suspends: ['name_mismatch', 'story_mismatch', 'undeclared_value'], hides: { document: 'form' } },
    { id: 'rush', span: 2, fromDay: 8, suspends: [], hides: {}, speed: 2 },
    { id: 'visitors', span: 1, fromDay: 8, suspends: [], hides: {}, stakes: 2 },
  ],
};

/**
 * The chief has wishes. Two of them agree with the rules, so a wish never gives the answer away.
 * Texts: `order.<id>.note`, and `order.<id>.obeyed|refused` for the mail on the day after.
 */
export const orders: ContentPack['orders'] = {
  list: [
    { id: 'barber', day: 9, wants: 'pass', right: false },
    { id: 'parking', day: 11, wants: 'detain', right: false },
    { id: 'neighbor', day: 14, wants: 'pass', right: true },
    { id: 'golf', day: 16, wants: 'pass', right: false },
    { id: 'quota', day: 18, wants: 'fine', right: false },
    { id: 'tip', day: 20, wants: 'detain', right: true },
    { id: 'uncle', day: 22, wants: 'pass', right: false },
    { id: 'souvenir', day: 24, wants: 'seize', right: false },
    { id: 'guest', day: 30, wants: 'pass', right: false, story: 'courier' },
  ],
  obeyed: { money: 40, reputation: -10 },
  refused: { money: -15, reputation: 2 },
};

export const afterLastDay: ContentPack['afterLastDay'] = {
  guilty: [4, 6],
  itemCount: [4, 5],
  comboChance: 0.4,
};

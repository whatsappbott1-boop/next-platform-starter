import type { Mutation, ScenarioDef } from '@/engine';

type Options = Partial<Pick<ScenarioDef, 'needs' | 'unless' | 'minDay' | 'weight' | 'company'>>;

const DECLARED = { doc: 'form', field: 'declared' } as const;
const PRESCRIBED = { doc: 'prescription', field: 'items' } as const;
const CERTIFIED = { doc: 'health', field: 'items' } as const;

const violation = (
  id: string,
  group: string,
  breaks: readonly string[],
  ops: readonly Mutation[],
  options: Options = {},
): ScenarioDef => ({
  id,
  kind: 'violation',
  about: breaks[0] ?? null,
  breaks,
  needs: breaks.slice(0, 1),
  unless: [],
  group,
  minDay: 1,
  weight: 1,
  ops,
  ...options,
});

/** Something forbidden in the bag: the owner either admits it or denies it when asked. */
const inBag = (
  id: string,
  breaks: readonly string[],
  ops: readonly Mutation[],
  options: Options = {},
  admission?: string,
): ScenarioDef[] => [
  violation(
    `${id}_admitted`,
    'bag',
    breaks,
    [...ops, { setAnswer: 'contents', to: { value: 'admit' }, ...(admission ? { line: admission } : {}) }],
    options,
  ),
  violation(`${id}_denied`, 'bag', [...breaks, 'denied_bag'], [...ops, { setAnswer: 'contents', to: { value: 'deny' } }], {
    ...options,
    weight: (options.weight ?? 1) * 1.3,
  }),
];

const decoy = (
  id: string,
  group: string,
  about: string | null,
  ops: readonly Mutation[],
  options: Options = {},
): ScenarioDef => ({
  id,
  kind: 'decoy',
  about,
  breaks: [],
  needs: about ? [about] : [],
  unless: [],
  group,
  minDay: 1,
  weight: 1,
  ops,
  ...options,
});

/** Goods that a later rule will regulate, but that are perfectly legal today. */
const notYet = (ruleId: string, ops: readonly Mutation[]): ScenarioDef =>
  decoy(`legal_before_${ruleId}`, 'bagDecoy', null, ops, { unless: [ruleId], minDay: 2, weight: 0.35 });

export const scenarios: readonly ScenarioDef[] = [
  // ── Violations: bag ──
  ...inBag('prohibited', ['prohibited'], [{ addItem: 'prohibited' }]),
  ...inBag('undeclared', ['undeclared_value'], [{ addItem: 'valuable' }]),
  ...inBag('food', ['fresh_food'], [{ addItem: 'food' }]),
  ...inBag('bulk', ['bulk_goods'], [{ addItem: 'everyday', qty: [4, 6] }], {}, 'say.admit.bulk'),
  ...inBag('medicine', ['medicine'], [{ addItem: 'medicine' }]),
  ...inBag('wrong_prescription', ['medicine'], [{ addItem: 'medicine' }, { listItem: 'medicine', in: PRESCRIBED }], {
    weight: 0.7,
  }),
  ...inBag('living', ['living_things'], [{ addItem: 'living' }]),
  ...inBag('wrong_certificate', ['living_things'], [{ addItem: 'living' }, { listItem: 'living', in: CERTIFIED }], {
    weight: 0.7,
  }),
  violation('hidden_trinket', 'bag', ['hidden_compartment', 'denied_bag'], [{ addItem: 'everyday', hidden: true }]),
  violation(
    'hidden_loot',
    'bag',
    ['hidden_compartment', 'undeclared_value', 'denied_bag'],
    [{ addItem: 'valuable', hidden: true }],
  ),
  // ── Violations: documents ──
  violation('expired_recently', 'expiry', ['expired_passport'], [
    { setField: { doc: 'passport', field: 'expiry' }, to: { sum: [{ world: 'today' }, { int: [-40, -3] }] } },
  ]),
  violation('expired_long_ago', 'expiry', ['expired_passport'], [
    { setField: { doc: 'passport', field: 'expiry' }, to: { sum: [{ world: 'today' }, { int: [-1500, -200] }] } },
  ]),
  violation('other_last_name', 'name', ['name_mismatch'], [
    {
      setField: { doc: 'form', field: 'name' },
      to: { join: [{ var: 'firstName' }, { pickOther: 'lastNames', than: { var: 'lastName' } }] },
    },
  ]),
  violation('other_first_name', 'name', ['name_mismatch'], [
    {
      setField: { doc: 'form', field: 'name' },
      to: { join: [{ pickOther: 'firstNames', than: { var: 'firstName' } }, { var: 'lastName' }] },
    },
  ]),
  violation('forged_seal', 'seal', ['forged_seal'], [
    {
      setField: { doc: 'passport', field: 'seal' },
      to: { pickOther: 'seals', than: { field: { doc: 'passport', field: 'seal' } } },
    },
  ]),
  // ── Violations: answers ──
  violation('other_stay', 'stay', ['story_mismatch'], [
    { setAnswer: 'stay', to: { sum: [{ field: { doc: 'form', field: 'stay' } }, { int: [4, 25] }] } },
  ]),
  violation('other_origin', 'origin', ['story_mismatch'], [
    { setAnswer: 'origin', to: { pickOther: 'countries', than: { field: { doc: 'passport', field: 'country' } } } },
  ]),
  violation('other_purpose', 'purpose', ['story_mismatch'], [
    { setAnswer: 'purpose', to: { pickOther: 'purposes', than: { field: { doc: 'form', field: 'purpose' } } } },
  ]),

  // ── Violations: the second person ──
  violation('company_expired', 'expiry', ['expired_passport'], [
    { setField: { doc: 'companion', field: 'expiry' }, to: { sum: [{ world: 'today' }, { int: [-400, -2] }] } },
  ], { company: true }),
  violation('company_other_name', 'name', ['name_mismatch'], [
    {
      setField: { doc: 'form', field: 'companion' },
      to: { join: [{ pickOther: 'firstNames', than: { var: 'companionFirst' } }, { var: 'lastName' }] },
    },
  ], { company: true }),
  violation('company_forged_seal', 'seal', ['forged_seal'], [
    {
      setField: { doc: 'companion', field: 'seal' },
      to: { pickOther: 'seals', than: { field: { doc: 'companion', field: 'seal' } } },
    },
  ], { company: true, weight: 0.6 }),
  violation('company_other_stay', 'stay', ['story_mismatch'], [
    { setAnswer: 'companion', to: { sum: [{ field: { doc: 'form', field: 'stay' } }, { int: [3, 14] }] } },
  ], { company: true }),

  // ── Decoys: suspicious at first glance, fine on a second look ──
  decoy('nervous_wreck', 'mood', null, [{ setMood: 3 }], { weight: 0.25 }),
  // Same words as a real confession, about something harmless. Same group as the real ones,
  // because two confessions from one person would contradict each other.
  decoy('harmless_confession', 'bag', null, [
    { addItem: 'everyday' },
    { setAnswer: 'contents', to: { value: 'admit' } },
  ], { weight: 1.5 }),
  decoy('expires_soon', 'expiry', 'expired_passport', [
    { setField: { doc: 'passport', field: 'expiry' }, to: { sum: [{ world: 'today' }, { int: [2, 9] }] } },
  ]),
  decoy('declared_valuable', 'bagDecoy', 'undeclared_value', [{ addItem: 'valuable', coveredBy: DECLARED }]),
  decoy('stay_one_week', 'stay', 'story_mismatch', [
    { setField: { doc: 'form', field: 'stay' }, to: { value: 7 } },
    { setAnswer: 'stay', to: { value: 7 }, line: 'say.stay.week' },
  ], { weight: 0.5 }),
  decoy('stay_two_weeks', 'stay', 'story_mismatch', [
    { setField: { doc: 'form', field: 'stay' }, to: { value: 14 } },
    { setAnswer: 'stay', to: { value: 14 }, line: 'say.stay.fortnight' },
  ], { weight: 0.5 }),
  decoy('three_of_a_kind', 'bagDecoy', 'bulk_goods', [{ addItem: 'everyday', qty: [3, 3] }]),
  decoy('valid_prescription', 'bagDecoy', 'medicine', [{ addItem: 'medicine', coveredBy: PRESCRIBED }]),
  decoy('valid_certificate', 'bagDecoy', 'living_things', [{ addItem: 'living', coveredBy: CERTIFIED }]),
  notYet('undeclared_value', [{ addItem: 'valuable' }]),
  notYet('fresh_food', [{ addItem: 'food' }]),
  notYet('bulk_goods', [{ addItem: 'everyday', qty: [4, 6] }]),
  notYet('medicine', [{ addItem: 'medicine' }]),
  notYet('living_things', [{ addItem: 'living' }]),
];

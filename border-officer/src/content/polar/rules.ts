import type { Condition, ContentPack, RuleDef, ScenarioDef, TellsDef } from '@/engine';

import { pressing as homePressing, tells as homeTells } from '../rules';
import { decoy, inBag, notYet, violation } from '../scenarioKit';

const BAG = 'bag';
const LIE = 'lie';

const passport = (field: string) => ({ doc: 'passport', field });
const ticket = (field: string) => ({ doc: 'ticket', field });
const form = (field: string) => ({ doc: 'form', field });

const deniesTheBag: Condition = {
  all: [{ compare: [{ answer: 'contents' }, 'eq', { value: 'deny' }] }, { ruleBroken: BAG }],
};

/** Seven rules are new. The other five ask for different papers than at home. */
export const rules: readonly RuleDef[] = [
  { id: 'melting', decision: 'seize', tags: [BAG], station: 'bag', weight: 1.9, brokenWhen: { hasItem: { tag: 'hot' } } },
  // Not a thing in the bag, so nobody can be asked about it or lie about it.
  { id: 'no_coat', decision: 'fine', tags: [], station: 'bag', brokenWhen: { lacksItem: 'warm' } },
  {
    id: 'story_mismatch',
    decision: 'fine',
    tags: [LIE],
    station: 'talk',
    // The other airport has more to compare in the papers, so the bag and the talk need more weight here.
    weight: 6,
    brokenWhen: {
      any: [
        { compare: [{ answer: 'origin' }, 'neq', ticket('from')] },
        { compare: [{ answer: 'purpose' }, 'neq', form('purpose')] },
        { compare: [{ answer: 'stay' }, 'neq', form('stay')] },
      ],
    },
  },
  {
    id: 'short_validity',
    decision: 'fine',
    tags: [],
    station: 'docs',
    brokenWhen: { compare: [passport('expiry'), 'lt', { world: 'limit' }] },
  },
  { id: 'long_stay', decision: 'fine', tags: [], station: 'docs', brokenWhen: { compare: [form('stay'), 'gt', { value: 14 }] } },
  {
    id: 'samples',
    decision: 'seize',
    tags: [BAG],
    station: 'bag',
    weight: 1.9,
    brokenWhen: { hasItem: { tag: 'sample', notListedIn: { doc: 'permit', field: 'items' } } },
  },
  { id: 'denied_bag', decision: 'detain', tags: [LIE], station: 'talk', brokenWhen: deniesTheBag },
  {
    id: 'name_mismatch',
    decision: 'detain',
    tags: [LIE],
    station: 'docs',
    brokenWhen: { compare: [passport('name'), 'neq', ticket('name')] },
  },
  {
    id: 'living_things',
    decision: 'seize',
    tags: [BAG],
    station: 'bag',
    weight: 1.9,
    brokenWhen: { hasItem: { tag: 'living', notListedIn: { doc: 'health', field: 'items' } } },
  },
  { id: 'pieces', decision: 'fine', tags: [], station: 'bag', brokenWhen: { compare: [ticket('pieces'), 'neq', { pieces: true }] } },
  {
    id: 'forged_seal',
    decision: 'detain',
    tags: [LIE],
    station: 'docs',
    brokenWhen: { compare: [passport('seal'), 'neq', { lookup: 'seals', key: passport('country') }] },
  },
  { id: 'hidden_compartment', decision: 'detain', tags: [BAG, LIE], station: 'bag', brokenWhen: { hasItem: { hidden: true } } },
];

export const deception: Condition = { any: [{ ruleBroken: LIE }, deniesTheBag] };

export const tells: TellsDef = {
  ...homeTells,
  lies: {
    origin: { compare: [{ answer: 'origin' }, 'neq', ticket('from')] },
    purpose: { compare: [{ answer: 'purpose' }, 'neq', form('purpose')] },
    stay: { compare: [{ answer: 'stay' }, 'neq', form('stay')] },
    contents: deniesTheBag,
  },
};

/** Whoever comes here has pressed people before, so it is allowed as soon as answers count. */
export const pressing: ContentPack['pressing'] = {
  ...homePressing,
  fromDay: 3,
  slips: Object.fromEntries(Object.entries(homePressing.slips).filter(([question]) => question in tells.lies)),
};

const PERMITTED = { doc: 'permit', field: 'items' } as const;
const CERTIFIED = { doc: 'health', field: 'items' } as const;

export const scenarios: readonly ScenarioDef[] = [
  // ── Violations: bag ──
  ...inBag('melting', ['melting'], [{ addItem: 'hot' }]),
  ...inBag('sample', ['samples'], [{ addItem: 'sample' }]),
  ...inBag('wrong_permit', ['samples'], [{ addItem: 'sample' }, { listItem: 'sample', in: PERMITTED }], { weight: 0.7 }),
  ...inBag('living', ['living_things'], [{ addItem: 'living' }]),
  ...inBag('wrong_certificate', ['living_things'], [{ addItem: 'living' }, { listItem: 'living', in: CERTIFIED }], { weight: 0.7 }),
  violation('hidden_trinket', 'bag', ['hidden_compartment', 'denied_bag'], [{ addItem: 'everyday', hidden: true }]),
  violation('hidden_salt', 'bag', ['hidden_compartment', 'melting', 'denied_bag'], [{ addItem: 'hot', hidden: true }]),
  violation('no_coat', 'coat', ['no_coat'], [{ removeItem: 'warm' }]),
  violation('extra_piece', 'pieces', ['pieces'], [{ setField: ticket('pieces'), to: { sum: [{ pieces: true }, { int: [-2, -1] }] } }]),
  violation('lost_piece', 'pieces', ['pieces'], [{ setField: ticket('pieces'), to: { sum: [{ pieces: true }, { int: [1, 2] }] } }]),
  // ── Violations: documents ──
  violation('ends_too_soon', 'expiry', ['short_validity'], [
    { setField: passport('expiry'), to: { sum: [{ world: 'today' }, { int: [2, 28] }] } },
  ], { weight: 1.5 }),
  violation('expired', 'expiry', ['short_validity'], [
    { setField: passport('expiry'), to: { sum: [{ world: 'today' }, { int: [-500, -3] }] } },
  ], { weight: 0.5 }),
  violation('long_stay', 'stay', ['long_stay'], [
    { setField: form('stay'), to: { int: [15, 40] } },
    { setAnswer: 'stay', to: { field: form('stay') } },
  ]),
  violation('other_last_name', 'name', ['name_mismatch'], [
    { setField: ticket('name'), to: { join: [{ var: 'firstName' }, { pickOther: 'lastNames', than: { var: 'lastName' } }] } },
  ]),
  violation('other_first_name', 'name', ['name_mismatch'], [
    { setField: ticket('name'), to: { join: [{ pickOther: 'firstNames', than: { var: 'firstName' } }, { var: 'lastName' }] } },
  ]),
  violation('forged_seal', 'seal', ['forged_seal'], [
    { setField: passport('seal'), to: { pickOther: 'seals', than: { field: passport('seal') } } },
  ]),
  // ── Violations: answers ──
  violation('other_stay', 'stay', ['story_mismatch'], [
    { setAnswer: 'stay', to: { sum: [{ field: form('stay') }, { int: [2, 9] }] } },
  ]),
  violation('other_origin', 'origin', ['story_mismatch'], [
    { setAnswer: 'origin', to: { pickOther: 'countries', than: { field: ticket('from') } } },
  ]),
  violation('other_purpose', 'purpose', ['story_mismatch'], [
    { setAnswer: 'purpose', to: { pickOther: 'purposes', than: { field: form('purpose') } } },
  ]),
  // A stopover is fine. Naming the passport instead of the airport they really came from is not.
  violation('hides_the_stopover', 'origin', ['story_mismatch'], [
    { setField: ticket('from'), to: { pickOther: 'countries', than: { field: passport('country') } } },
  ]),

  // ── Decoys ──
  decoy('nervous_wreck', 'mood', null, [{ setMood: 3 }], { weight: 0.25 }),
  decoy('harmless_confession', 'bag', null, [{ addItem: 'everyday' }, { setAnswer: 'contents', to: { value: 'admit' } }], { weight: 1.5 }),
  decoy('stopover', 'origin', 'story_mismatch', [
    { setField: ticket('from'), to: { pickOther: 'countries', than: { field: passport('country') } } },
    { setAnswer: 'origin', to: { field: ticket('from') } },
  ], { weight: 1.5 }),
  decoy('valid_a_month', 'expiry', 'short_validity', [
    { setField: passport('expiry'), to: { sum: [{ world: 'limit' }, { int: [0, 6] }] } },
  ]),
  decoy('stay_one_week', 'stay', 'story_mismatch', [
    { setField: form('stay'), to: { value: 7 } },
    { setAnswer: 'stay', to: { value: 7 }, line: 'say.stay.week' },
  ], { weight: 0.5 }),
  decoy('stay_two_weeks', 'stay', 'long_stay', [
    { setField: form('stay'), to: { value: 14 } },
    { setAnswer: 'stay', to: { value: 14 }, line: 'say.stay.fortnight' },
  ]),
  decoy('valid_permit', 'bagDecoy', 'samples', [{ addItem: 'sample', coveredBy: PERMITTED }]),
  decoy('valid_certificate', 'bagDecoy', 'living_things', [{ addItem: 'living', coveredBy: CERTIFIED }]),
  decoy('counted_stack', 'bagDecoy', 'pieces', [{ addItem: 'everyday', qty: [2, 4] }]),
  notYet('samples', [{ addItem: 'sample' }]),
  notYet('living_things', [{ addItem: 'living' }]),
];

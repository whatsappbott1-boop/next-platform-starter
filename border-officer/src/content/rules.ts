import type { Condition, DecisionDef, PressingDef, RuleDef, TellsDef } from '@/engine';

export const decisions: readonly DecisionDef[] = [
  { id: 'pass', severity: 0 },
  { id: 'fine', severity: 1 },
  { id: 'seize', severity: 2 },
  { id: 'detain', severity: 3 },
];

/** Tag of every rule whose proof lies in the bag. */
const BAG = 'bag';
/** Tag of every rule that can only be broken by saying or showing something untrue. */
const LIE = 'lie';

const passport = (field: string) => ({ doc: 'passport', field });
const form = (field: string) => ({ doc: 'form', field });
/** Passport of a second person. Rules read it only if there is one. */
const companion = (field: string) => ({ doc: 'companion', field });

const notCovered = (tag: string, doc: string, field: string): Condition => ({
  hasItem: { tag, notListedIn: { doc, field } },
});

const deniesTheBag: Condition = {
  all: [{ compare: [{ answer: 'contents' }, 'eq', { value: 'deny' }] }, { ruleBroken: BAG }],
};

export const rules: readonly RuleDef[] = [
  {
    id: 'prohibited',
    decision: 'seize',
    tags: [BAG],
    station: 'bag',
    brokenWhen: { hasItem: { tag: 'prohibited' } },
  },
  {
    id: 'expired_passport',
    decision: 'fine',
    tags: [],
    station: 'docs',
    brokenWhen: {
      any: [passport, companion].map((papers): Condition => ({ compare: [papers('expiry'), 'lt', { world: 'today' }] })),
    },
  },
  {
    id: 'name_mismatch',
    decision: 'detain',
    tags: [LIE],
    station: 'docs',
    brokenWhen: {
      any: [
        { compare: [passport('name'), 'neq', form('name')] },
        { compare: [companion('name'), 'neq', form('companion')] },
      ],
    },
  },
  {
    id: 'undeclared_value',
    decision: 'fine',
    tags: [BAG],
    station: 'bag',
    brokenWhen: notCovered('valuable', 'form', 'declared'),
  },
  {
    id: 'story_mismatch',
    decision: 'fine',
    tags: [LIE],
    station: 'talk',
    // Several ways to break it, and the reason to talk to people before lying about the bag counts.
    weight: 5,
    brokenWhen: {
      any: [
        { compare: [{ answer: 'origin' }, 'neq', passport('country')] },
        { compare: [{ answer: 'purpose' }, 'neq', form('purpose')] },
        { compare: [{ answer: 'stay' }, 'neq', form('stay')] },
        { compare: [{ answer: 'companion' }, 'neq', form('stay')] },
      ],
    },
  },
  {
    id: 'fresh_food',
    decision: 'seize',
    tags: [BAG],
    station: 'bag',
    brokenWhen: { hasItem: { tag: 'food' } },
  },
  {
    id: 'forged_seal',
    decision: 'detain',
    tags: [LIE],
    station: 'docs',
    brokenWhen: {
      any: [passport, companion].map(
        (papers): Condition => ({ compare: [papers('seal'), 'neq', { lookup: 'seals', key: papers('country') }] }),
      ),
    },
  },
  {
    id: 'bulk_goods',
    decision: 'fine',
    tags: [BAG],
    station: 'bag',
    brokenWhen: { hasItem: { minQty: 4 } },
  },
  {
    id: 'medicine',
    decision: 'seize',
    tags: [BAG],
    station: 'bag',
    brokenWhen: notCovered('medicine', 'prescription', 'items'),
  },
  {
    id: 'denied_bag',
    decision: 'detain',
    tags: [LIE],
    station: 'talk',
    brokenWhen: deniesTheBag,
  },
  {
    id: 'living_things',
    decision: 'seize',
    tags: [BAG],
    station: 'bag',
    brokenWhen: notCovered('living', 'health', 'items'),
  },
  {
    id: 'hidden_compartment',
    decision: 'detain',
    tags: [BAG, LIE],
    station: 'bag',
    brokenWhen: { hasItem: { hidden: true } },
  },
];

/** Answers "were they lying?", which is a different question from "which rule was broken?". */
export const deception: Condition = { any: [{ ruleBroken: LIE }, deniesTheBag] };

/** Liars give themselves away more often than honest people, but far from always. */
export const tells: TellsDef = {
  // The day on which answers begin to count.
  firstDay: 3,
  lying: 0.65,
  honest: 0.12,
  lies: {
    origin: { compare: [{ answer: 'origin' }, 'neq', passport('country')] },
    purpose: { compare: [{ answer: 'purpose' }, 'neq', form('purpose')] },
    stay: { compare: [{ answer: 'stay' }, 'neq', form('stay')] },
    companion: { compare: [{ answer: 'companion' }, 'neq', form('stay')] },
    contents: deniesTheBag,
  },
  lines: Array.from({ length: 8 }, (_, index) => `tell.${index + 1}`),
};

/** "Are you sure?" Two days after answers begin to count. */
export const pressing: PressingDef = {
  fromDay: 5,
  caught: { money: 10, reputation: 1 },
  offended: { money: 0, reputation: -3 },
  slips: Object.fromEntries(
    Object.keys(tells.lies).map((question) => [question, Array.from({ length: 4 }, (_, index) => `press.${question}.${index + 1}`)]),
  ),
  honest: Array.from({ length: 8 }, (_, index) => `press.honest.${index + 1}`),
};

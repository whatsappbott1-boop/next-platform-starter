import type { Condition, DecisionDef, RuleDef } from '@/engine';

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

const notCovered = (tag: string, doc: string, field: string): Condition => ({
  hasItem: { tag, notListedIn: { doc, field } },
});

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
    brokenWhen: { compare: [passport('expiry'), 'lt', { world: 'today' }] },
  },
  {
    id: 'name_mismatch',
    decision: 'detain',
    tags: [LIE],
    station: 'docs',
    brokenWhen: { compare: [passport('name'), 'neq', form('name')] },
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
    brokenWhen: {
      any: [
        { compare: [{ answer: 'purpose' }, 'neq', form('purpose')] },
        { compare: [{ answer: 'stay' }, 'neq', form('stay')] },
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
    brokenWhen: { compare: [passport('seal'), 'neq', { lookup: 'seals', key: passport('country') }] },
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
    brokenWhen: { all: [{ compare: [{ answer: 'contents' }, 'eq', { value: 'deny' }] }, { ruleBroken: BAG }] },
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
export const deception: Condition = {
  any: [
    { ruleBroken: LIE },
    { all: [{ compare: [{ answer: 'contents' }, 'eq', { value: 'deny' }] }, { ruleBroken: BAG }] },
  ],
};

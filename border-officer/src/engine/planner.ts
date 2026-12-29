import { buildCase, buildStoryCase, intendedDecision } from './caseBuilder';
import { activeRules, circularOn, getDay } from './days';
import { findRule } from './evaluate';
import { createLineDeck } from './lines';
import { createRng, hashSeed, type Rng } from './rng';
import type { ContentPack, GameCase, ScenarioDef } from './types';

function usable(pack: ContentPack, kind: ScenarioDef['kind'], day: number, active: readonly string[]): ScenarioDef[] {
  return pack.scenarios.filter(
    (scenario) =>
      scenario.kind === kind &&
      scenario.minDay <= day &&
      scenario.needs.every((ruleId) => active.includes(ruleId)) &&
      !scenario.unless.some((ruleId) => active.includes(ruleId)),
  );
}

/** The broken rule that settles the decision. */
function decisiveRule(pack: ContentPack, scenario: ScenarioDef, active: readonly string[]): string {
  const broken = scenario.breaks.filter((ruleId) => active.includes(ruleId));
  const decision = intendedDecision(pack, broken);
  const rule = broken.find((ruleId) => findRule(pack, ruleId).decision === decision);
  if (rule === undefined) throw new Error(`Scenario "${scenario.id}" breaks no active rule`);
  return rule;
}

function pickViolation(
  pack: ContentPack,
  pool: readonly ScenarioDef[],
  active: readonly string[],
  used: ReadonlyMap<string, number>,
  rng: Rng,
): ScenarioDef {
  // The rule first, then the scenario: otherwise rules with many scenarios dominate.
  const byRule = new Map<string, ScenarioDef[]>();
  for (const scenario of pool) {
    const ruleId = scenario.about ?? '';
    byRule.set(ruleId, [...(byRule.get(ruleId) ?? []), scenario]);
  }
  const timesUsed = (ruleId: string) => (byRule.get(ruleId) ?? []).reduce((sum, { id }) => sum + (used.get(id) ?? 0), 0);
  const ruleId = rng.weighted([...byRule.keys()], (id) => (findRule(pack, id).weight ?? 1) / (1 + timesUsed(id)));
  return rng.weighted(byRule.get(ruleId) ?? [], (scenario) => scenario.weight / (1 + 3 * (used.get(scenario.id) ?? 0)));
}

/**
 * Decides who is guilty of what on one day. Returns one list of scenarios per free slot.
 * A day that introduces a rule, or an order that puts the focus on one, shows it being broken twice.
 */
function planScenarios(pack: ContentPack, day: number, slots: number, rng: Rng): ScenarioDef[][] {
  const definition = getDay(pack, day);
  const active = activeRules(pack, day);
  const violations = usable(pack, 'violation', day, active);
  const decoys = usable(pack, 'decoy', day, active);
  const used = new Map<string, number>();
  const plan: ScenarioDef[][] = [];
  const add = (...scenarios: ScenarioDef[]) => {
    for (const { id } of scenarios) used.set(id, (used.get(id) ?? 0) + 1);
    plan.push(scenarios);
  };
  const pickDecoy = (pool: readonly ScenarioDef[]): ScenarioDef =>
    rng.weighted(pool, (scenario) => scenario.weight / (1 + 3 * (used.get(scenario.id) ?? 0)));

  const guilty = Math.min(slots, rng.int(definition.guilty[0], definition.guilty[1]));
  const newRule = definition.newRule ?? circularOn(pack, day)?.focus ?? null;
  if (newRule) {
    const showcase = violations.filter((scenario) => decisiveRule(pack, scenario, active) === newRule);
    // A story person who breaks the rule is one of the two.
    const told = definition.fixed.filter(({ story }) =>
      pack.stories.some((entry) => entry.id === story && entry.breaks.includes(newRule)),
    ).length;
    for (let i = 0; i < Math.min(2 - told, guilty); i++) {
      add(rng.weighted(showcase, (scenario) => scenario.weight / (1 + 3 * (used.get(scenario.id) ?? 0))));
    }
  }
  while (plan.length < guilty) {
    const main = pickViolation(pack, violations, active, used, rng);
    const extras = [...violations, ...decoys].filter((scenario) => scenario.group !== main.group);
    if (extras.length > 0 && rng.chance(definition.comboChance)) add(main, pickDecoy(extras));
    else add(main);
  }

  // Something that looks like today's news but is fine: close to the new rule, or allowed for a day.
  const suspended = circularOn(pack, day)?.suspends ?? [];
  const lookalikes = decoys.filter(
    (scenario) =>
      (newRule !== null && scenario.about === newRule) || scenario.unless.some((ruleId) => suspended.includes(ruleId)),
  );
  if (lookalikes.length > 0 && plan.length < slots) add(rng.pick(lookalikes));
  while (plan.length < slots) {
    if (decoys.length === 0 || !rng.chance(0.7)) {
      add();
      continue;
    }
    const first = pickDecoy(decoys);
    const others = decoys.filter((scenario) => scenario.group !== first.group);
    if (others.length > 0 && rng.chance(0.3)) add(first, pickDecoy(others));
    else add(first);
  }
  return rng.shuffle(plan);
}

/** What a shift remembers of the career so far. Changes only words, never who is guilty. */
export interface ShiftContext {
  readonly deckSeed: number;
  /** Number of shifts played before this one. */
  readonly turn: number;
  /** How earlier story people were judged. */
  readonly past: Readonly<Record<string, boolean>>;
}

/** All people of one shift, in order of appearance. Deterministic for a given seed and context. */
export function buildShiftCases(
  pack: ContentPack,
  day: number,
  seed: number,
  context: ShiftContext = { deckSeed: seed, turn: day, past: {} },
): GameCase[] {
  const definition = getDay(pack, day);
  const active = activeRules(pack, day);
  const total = pack.economy.casesPerShift;
  const rng = createRng(hashSeed(pack.id, 'shift', seed, day));

  const plan = planScenarios(pack, day, total - definition.fixed.length, rng.fork('plan'));
  const people = rng.fork('people');
  const deck = createLineDeck(context.deckSeed, context.turn);
  const crowd = people.shuffle(pack.archetypes.filter((archetype) => archetype.minDay <= day));

  return Array.from({ length: total }, (_, slot) => {
    const id = `d${day}-s${seed.toString(36)}-${slot}`;
    const caseSeed = hashSeed(pack.id, 'case', seed, day, slot);
    const fixed = definition.fixed.find((entry) => entry.slot === slot);
    if (fixed) {
      const story = pack.stories.find((entry) => entry.id === fixed.story);
      if (!story) throw new Error(`Unknown story "${fixed.story}"`);
      return buildStoryCase(pack, story, { id, day, seed: caseSeed, activeRules: active, deck, past: context.past });
    }
    const archetype = crowd[slot % crowd.length];
    if (!archetype) throw new Error('No archetype is available');
    return buildCase(pack, {
      id,
      day,
      seed: caseSeed,
      archetype,
      itemCount: definition.itemCount,
      scenarios: plan.pop() ?? [],
      activeRules: active,
      deck,
    });
  });
}

import { buildCase, buildStoryCase, intendedDecision } from './caseBuilder';
import { activeRules, getDay } from './days';
import { findRule } from './evaluate';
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
  // Decision first, then rule, then scenario: otherwise decisions with many scenarios dominate.
  const byRule = new Map<string, ScenarioDef[]>();
  for (const scenario of pool) {
    const ruleId = decisiveRule(pack, scenario, active);
    byRule.set(ruleId, [...(byRule.get(ruleId) ?? []), scenario]);
  }
  const decisions = [...new Set([...byRule.keys()].map((ruleId) => findRule(pack, ruleId).decision))];
  const decision = rng.pick(decisions);
  const ruleId = rng.pick([...byRule.keys()].filter((entry) => findRule(pack, entry).decision === decision));
  return rng.weighted(byRule.get(ruleId) ?? [], (scenario) => scenario.weight / (1 + 3 * (used.get(scenario.id) ?? 0)));
}

/**
 * Decides who is guilty of what on one day. Returns one list of scenarios per free slot.
 * A day that introduces a rule always shows that rule being broken twice.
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
  const { newRule } = definition;
  if (newRule) {
    const showcase = violations.filter((scenario) => decisiveRule(pack, scenario, active) === newRule);
    for (let i = 0; i < Math.min(2, guilty); i++) {
      add(rng.weighted(showcase, (scenario) => scenario.weight / (1 + 3 * (used.get(scenario.id) ?? 0))));
    }
  }
  while (plan.length < guilty) {
    const main = pickViolation(pack, violations, active, used, rng);
    const extras = [...violations, ...decoys].filter((scenario) => scenario.group !== main.group);
    if (extras.length > 0 && rng.chance(definition.comboChance)) add(main, pickDecoy(extras));
    else add(main);
  }

  const lookalikes = decoys.filter((scenario) => newRule !== null && scenario.about === newRule);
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

/** All people of one shift, in order of appearance. Deterministic for a given seed. */
export function buildShiftCases(pack: ContentPack, day: number, seed: number): GameCase[] {
  const definition = getDay(pack, day);
  const active = activeRules(pack, day);
  const total = pack.economy.casesPerShift;
  const rng = createRng(hashSeed(pack.id, 'shift', seed, day));

  const plan = planScenarios(pack, day, total - definition.fixed.length, rng.fork('plan'));
  const people = rng.fork('people');
  const crowd = people.shuffle(pack.archetypes.filter((archetype) => archetype.minDay <= day));

  return Array.from({ length: total }, (_, slot) => {
    const id = `d${day}-s${seed.toString(36)}-${slot}`;
    const caseSeed = hashSeed(pack.id, 'case', seed, day, slot);
    const fixed = definition.fixed.find((entry) => entry.slot === slot);
    if (fixed) {
      const story = pack.stories.find((entry) => entry.id === fixed.story);
      if (!story) throw new Error(`Unknown story "${fixed.story}"`);
      return buildStoryCase(pack, story, { id, day, seed: caseSeed, activeRules: active });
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
    });
  });
}

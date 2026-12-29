import { buildCase, buildStoryCase, intendedDecision } from './caseBuilder';
import { activeRules, circularOn, planOf } from './days';
import { findRule } from './evaluate';
import { createLineDeck } from './lines';
import { createRng, hashSeed, type Rng } from './rng';
import type { ContentPack, DayDef, EventDef, GameCase, OrderDef, ScenarioDef, ShiftContext, ShiftMode } from './types';

function usable(pack: ContentPack, kind: ScenarioDef['kind'], day: number, active: readonly string[]): ScenarioDef[] {
  return pack.scenarios.filter(
    (scenario) =>
      scenario.kind === kind &&
      scenario.minDay <= day &&
      (!scenario.company || (pack.company !== null && pack.company.fromDay <= day)) &&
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
function planScenarios(pack: ContentPack, day: number, definition: DayDef, slots: number, rng: Rng): ScenarioDef[][] {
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

/** Whether somebody can still be judged fairly while an event keeps part of the evidence away. */
function survives(event: EventDef, scenarios: readonly ScenarioDef[]): boolean {
  return scenarios.every(
    ({ breaks, about }) =>
      !breaks.some((ruleId) => event.suspends.includes(ruleId)) && (about === null || !event.suspends.includes(about)),
  );
}

/**
 * At most one event per shift. People whose case needs what the event hides trade places with
 * others, so the event never changes how many are guilty. Without a fair arrangement there is no event.
 */
function planEvent(
  pack: ContentPack,
  day: number,
  definition: DayDef,
  cases: (readonly ScenarioDef[] | null)[],
  rng: Rng,
): { readonly event: EventDef; readonly slots: readonly number[] } | null {
  const focus = definition.newRule ?? circularOn(pack, day)?.focus;
  const possible = pack.events.list.filter(
    (event) => event.fromDay <= day && (focus === undefined || focus === null || !event.suspends.includes(focus)),
  );
  if (possible.length === 0 || !rng.chance(pack.events.chance)) return null;
  const event = rng.pick(possible);
  const runs = cases.flatMap((_, start) => {
    const slots = Array.from({ length: event.span }, (_unused, offset) => start + offset);
    // Nobody is surprised at the very start, and story people keep their evidence.
    return start > 0 && slots.every((slot) => cases[slot]) ? [slots] : [];
  });
  if (runs.length === 0) return null;
  const slots = rng.pick(runs);
  const order = [...cases];
  const spare = rng.shuffle(order.flatMap((entry, slot) => (entry && !slots.includes(slot) && survives(event, entry) ? [slot] : [])));
  for (const slot of slots) {
    if (survives(event, order[slot] ?? [])) continue;
    const other = spare.pop();
    if (other === undefined) return null;
    [order[slot], order[other]] = [order[other] ?? null, order[slot] ?? null];
  }
  cases.splice(0, cases.length, ...order);
  return { event, slots };
}

/** Finds somebody the order can be about: for a right one it agrees with the rules, otherwise it does not. */
function placeOrder(order: OrderDef, cases: readonly GameCase[], rng: Rng): number | null {
  const slots = cases.flatMap((person, slot) => {
    if (order.story !== undefined) return person.storyId === order.story ? [slot] : [];
    const free = slot > 0 && person.storyId === null && person.event === null;
    return free && (person.truth.decision === order.wants) === order.right ? [slot] : [];
  });
  return slots.length > 0 ? rng.pick(slots) : null;
}

/** All people of one shift, in order of appearance. Deterministic for a given seed and context. */
export function buildShiftCases(
  pack: ContentPack,
  day: number,
  seed: number,
  context: ShiftContext = { deckSeed: seed, turn: day, past: {} },
  mode: ShiftMode = 'career',
): GameCase[] {
  const definition = planOf(pack, day, mode);
  const active = activeRules(pack, day);
  const total = pack.economy.casesPerShift;
  const rng = createRng(hashSeed(pack.id, mode === 'daily' ? 'daily' : 'shift', seed, day));

  const plan = planScenarios(pack, day, definition, total - definition.fixed.length, rng.fork('plan'));
  const people = rng.fork('people');
  const deck = createLineDeck(context.deckSeed, context.turn);
  const crowd = people.shuffle(pack.archetypes.filter((archetype) => archetype.minDay <= day));

  const scenarios = Array.from({ length: total }, (_, slot): readonly ScenarioDef[] | null =>
    definition.fixed.some((entry) => entry.slot === slot) ? null : (plan.pop() ?? []),
  );
  const career = mode === 'career';
  const planned = career ? planEvent(pack, day, definition, scenarios, rng.fork('event')) : null;
  const company = career && pack.company !== null && pack.company.fromDay <= day ? pack.company : null;
  const pairs = rng.fork('pairs');

  const cases = scenarios.map((entry, slot) => {
    const id = `d${day}-s${seed.toString(36)}-${slot}`;
    const caseSeed = hashSeed(pack.id, 'case', seed, day, slot);
    const together = pairs.chance(company?.chance ?? 0);
    if (!entry) {
      const fixed = definition.fixed.find((candidate) => candidate.slot === slot);
      const story = pack.stories.find((candidate) => candidate.id === fixed?.story);
      if (!story) throw new Error(`Unknown story "${fixed?.story ?? ''}"`);
      return buildStoryCase(pack, story, { id, day, seed: caseSeed, activeRules: active, deck, past: context.past });
    }
    const archetype = crowd[slot % crowd.length];
    if (!archetype) throw new Error('No archetype is available');
    const event = planned?.slots.includes(slot) ? planned.event : null;
    return buildCase(pack, {
      id,
      day,
      seed: caseSeed,
      archetype,
      itemCount: definition.itemCount,
      scenarios: entry,
      activeRules: event ? active.filter((ruleId) => !event.suspends.includes(ruleId)) : active,
      deck,
      event,
      company: together || entry.some((scenario) => scenario.company) ? company : null,
    });
  });

  const order = career ? pack.orders.list.find((entry) => entry.day === day) : undefined;
  const wished = order ? placeOrder(order, cases, rng.fork('order')) : null;
  return cases.map((person, slot) =>
    order && slot === wished ? { ...person, order: { id: order.id, wants: order.wants, right: order.right } } : person,
  );
}

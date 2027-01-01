import { worldOn } from './days';
import { countPieces, findRule, heaviestDecision, holds } from './evaluate';
import type { LineDeck } from './lines';
import { createRng, type Rng } from './rng';
import type {
  ArchetypeDef,
  CaseItem,
  Companion,
  CompanyDef,
  ContentPack,
  EventDef,
  Evidence,
  GameCase,
  Line,
  Mutation,
  ScenarioDef,
  StoryDef,
  Value,
  ValueExpr,
} from './types';

type Documents = Record<string, Record<string, Value>>;

interface Draft {
  readonly vars: Record<string, Value>;
  readonly world: Readonly<Record<string, Value>>;
  readonly pools: Readonly<Record<string, readonly string[]>>;
  readonly documents: Documents;
  readonly items: CaseItem[];
  readonly answers: Record<string, { claim: Value; line?: string }>;
  mood: number;
}

function need<T>(value: T | undefined, what: string): T {
  if (value === undefined) throw new Error(`Content error: ${what} is missing`);
  return value;
}

function compute(expr: ValueExpr, draft: Draft, pack: ContentPack, rng: Rng): Value {
  const sub = (inner: ValueExpr) => compute(inner, draft, pack, rng);
  if ('value' in expr) return expr.value;
  if ('var' in expr) return need(draft.vars[expr.var], `variable "${expr.var}"`);
  if ('world' in expr) return need(draft.world[expr.world], `world value "${expr.world}"`);
  if ('field' in expr) {
    return need(draft.documents[expr.field.doc]?.[expr.field.field], `field "${expr.field.doc}.${expr.field.field}"`);
  }
  if ('pick' in expr) return rng.pick(need(draft.pools[expr.pick], `pool "${expr.pick}"`));
  if ('pickOther' in expr) {
    const than = sub(expr.than);
    return rng.pick(need(draft.pools[expr.pickOther], `pool "${expr.pickOther}"`).filter((entry) => entry !== than));
  }
  if ('int' in expr) return rng.int(expr.int[0], expr.int[1]);
  if ('pieces' in expr) return countPieces(draft.items);
  if ('sum' in expr) return expr.sum.reduce((total, part) => total + Number(sub(part)), 0);
  if ('join' in expr) return expr.join.map((part) => String(sub(part))).join(' ');
  const key = String(sub(expr.key));
  return need(pack.tables[expr.lookup]?.[key], `entry "${key}" of table "${expr.lookup}"`);
}

function appendToList(documents: Documents, doc: string, field: string, itemId: string): void {
  const target = (documents[doc] ??= {});
  const current = target[field];
  target[field] = [...(Array.isArray(current) ? current : []), itemId];
}

function apply(mutation: Mutation, draft: Draft, pack: ContentPack, rng: Rng): void {
  if ('setField' in mutation) {
    const { doc, field } = mutation.setField;
    (draft.documents[doc] ??= {})[field] = compute(mutation.to, draft, pack, rng);
    return;
  }
  if ('setAnswer' in mutation) {
    draft.answers[mutation.setAnswer] = {
      claim: compute(mutation.to, draft, pack, rng),
      ...(mutation.line ? { line: mutation.line } : {}),
    };
    return;
  }
  if ('setMood' in mutation) {
    draft.mood = mutation.setMood;
    return;
  }

  if ('removeItem' in mutation) {
    const gone = (itemId: string) => pack.items.some(({ id, tags }) => id === itemId && tags.includes(mutation.removeItem));
    draft.items.splice(0, draft.items.length, ...draft.items.filter(({ itemId }) => !gone(itemId)));
    return;
  }

  const tag = 'addItem' in mutation ? mutation.addItem : mutation.listItem;
  const candidates = pack.items.filter(
    (item) => item.tags.includes(tag) && !draft.items.some((entry) => entry.itemId === item.id),
  );
  const { id } = rng.pick(candidates);
  if ('listItem' in mutation) {
    appendToList(draft.documents, mutation.in.doc, mutation.in.field, id);
    return;
  }
  draft.items.push({
    itemId: id,
    qty: mutation.qty ? rng.int(mutation.qty[0], mutation.qty[1]) : 1,
    hidden: mutation.hidden ?? false,
  });
  draft.vars['item'] = id;
  if (mutation.coveredBy) appendToList(draft.documents, mutation.coveredBy.doc, mutation.coveredBy.field, id);
}

function speak(pack: ContentPack, draft: Draft, deck: LineDeck): Record<string, Line> {
  const lines: Record<string, Line> = {};
  for (const question of pack.questions) {
    const params: Record<string, string | number> = {};
    const item = draft.vars['item'];
    if (typeof item === 'string') params['item'] = item;

    if (question.id === pack.mood.question) {
      const calm = draft.mood === 0;
      const text = deck.draw(calm ? 'calm' : 'nervous', calm ? pack.mood.calmLines : pack.mood.nervousLines);
      lines[question.id] = { text, params };
      continue;
    }
    const answer = draft.answers[question.id];
    // Some questions are only for two people traveling together.
    if (!answer) continue;
    if (typeof answer.claim === 'number' || typeof answer.claim === 'string') params[question.param ?? 'claim'] = answer.claim;
    const key = String(answer.claim) in question.lines ? String(answer.claim) : '*';
    lines[question.id] = {
      text: answer.line ?? deck.draw(`${question.id}.${key}`, question.lines[key] ?? []),
      params,
    };
  }
  return lines;
}

const MONTH = (day: number) => new Date(day * 86_400_000).getUTCMonth();

/** Lets some people give their answer in a roundabout way. Never touches what they claim. */
function rephrase(pack: ContentPack, draft: Draft, day: number, lines: Record<string, Line>, deck: LineDeck, rng: Rng): Record<string, Line> {
  return Object.fromEntries(
    Object.entries(lines).map(([id, line]) => {
      const way = pack.questions.find((question) => question.id === id)?.roundabout;
      const answer = draft.answers[id];
      if (!way || !answer || answer.line || day < way.fromDay || !rng.fork(id).chance(way.chance)) return [id, line];
      const value = compute(way.value, { ...draft, vars: { ...draft.vars, claim: answer.claim } }, pack, rng);
      if (typeof value !== 'number' && typeof value !== 'string') return [id, line];
      if (way.sameMonth && MONTH(Number(value)) !== MONTH(Number(draft.world['today']))) return [id, line];
      return [id, { text: deck.draw(`${id}.roundabout`, way.lines), params: { ...line.params, [way.param]: value } }];
    }),
  );
}

/** Whether an answer has to be worked out first. */
export function isRoundabout(pack: ContentPack, question: string, line: Line): boolean {
  return pack.questions.find(({ id }) => id === question)?.roundabout?.lines.includes(line.text) ?? false;
}

/** What the person does while answering. Decided after the evidence, which it can never change. */
function showTells(pack: ContentPack, draft: Draft, day: number, activeRules: readonly string[], rng: Rng): Record<string, string> {
  if (day < pack.tells.firstDay) return {};
  const evidence = evidenceOf(draft);
  return Object.fromEntries(
    Object.entries(pack.tells.lies).flatMap(([question, lie]) => {
      const chance = holds(pack, lie, evidence, activeRules) ? pack.tells.lying : pack.tells.honest;
      const line = rng.pick(pack.tells.lines);
      return question in draft.answers && rng.chance(chance) ? [[question, line]] : [];
    }),
  );
}

function evidenceOf(draft: Draft): Evidence {
  return {
    world: draft.world,
    documents: draft.documents,
    items: draft.items,
    answers: Object.fromEntries(Object.entries(draft.answers).map(([id, answer]) => [id, answer.claim])),
  };
}

/** The decision the author intended: the heaviest among the rules the scenarios break. */
export function intendedDecision(pack: ContentPack, brokenRules: readonly string[]): string {
  return heaviestDecision(
    pack,
    brokenRules.map((ruleId) => findRule(pack, ruleId).decision),
  );
}

/** What an event hides is gone for the player and for the rules alike. */
function hide(event: EventDef | null, evidence: Evidence): Evidence {
  if (!event) return evidence;
  const { bag, document } = event.hides;
  return {
    ...evidence,
    items: bag ? [] : evidence.items,
    documents: Object.fromEntries(Object.entries(evidence.documents).filter(([id]) => id !== document)),
  };
}

function finish(
  pack: ContentPack,
  draft: Draft,
  about: Omit<GameCase, 'mood' | 'evidence' | 'truth' | 'event' | 'order'>,
  event: EventDef | null,
  scenarios: readonly string[],
  brokenRules: readonly string[],
): GameCase {
  return {
    ...about,
    event: event?.id ?? null,
    order: null,
    mood: draft.mood,
    evidence: hide(event, evidenceOf(draft)),
    truth: { scenarios, brokenRules, decision: intendedDecision(pack, brokenRules) },
  };
}

export interface CaseRequest {
  readonly id: string;
  readonly day: number;
  readonly seed: number;
  readonly archetype: ArchetypeDef;
  readonly itemCount: readonly [number, number];
  readonly scenarios: readonly ScenarioDef[];
  readonly activeRules: readonly string[];
  readonly deck: LineDeck;
  readonly event: EventDef | null;
  /** Traveling with somebody. */
  readonly company: CompanyDef | null;
}

/**
 * Builds one person: first a consistent, innocent traveller, then the scenarios on top.
 *
 * Identity and scenario use separate random streams, so who somebody is can never
 * influence whether they are guilty.
 */
export function buildCase(pack: ContentPack, request: CaseRequest): GameCase {
  const { archetype, scenarios, activeRules, day, seed, deck, event, company } = request;
  const root = createRng(seed);
  const person = root.fork('person');
  const script = root.fork('script');

  const draft: Draft = {
    vars: {},
    world: worldOn(pack, day),
    pools: { ...pack.pools, archetypePurposes: archetype.purposes },
    documents: {},
    items: [],
    answers: {},
    mood: 0,
  };
  const { baseline } = pack;
  for (const [name, expr] of baseline.vars) draft.vars[name] = compute(expr, draft, pack, person);
  for (const [doc, fields] of Object.entries(baseline.documents)) {
    draft.documents[doc] = Object.fromEntries(
      Object.entries(fields).map(([field, expr]) => [field, compute(expr, draft, pack, person)]),
    );
  }
  for (const [question, expr] of Object.entries(baseline.answers)) {
    draft.answers[question] = { claim: compute(expr, draft, pack, person) };
  }
  const packed = person.shuffle(archetype.items).slice(0, person.int(request.itemCount[0], request.itemCount[1]));
  for (const itemId of packed) draft.items.push({ itemId, qty: person.chance(0.15) ? 2 : 1, hidden: false });
  for (const tag of baseline.packs ?? []) {
    draft.items.push({ itemId: person.pick(pack.items.filter((item) => item.tags.includes(tag))).id, qty: 1, hidden: false });
  }

  const together = root.fork('company');
  let companion: Companion | null = null;
  if (company) {
    for (const [name, expr] of company.vars) draft.vars[name] = compute(expr, draft, pack, together);
    for (const [doc, fields] of Object.entries(company.documents)) {
      const target = (draft.documents[doc] ??= {});
      for (const [field, expr] of Object.entries(fields)) target[field] = compute(expr, draft, pack, together);
    }
    companion = {
      name: String(need(draft.vars[company.nameVar], `variable "${company.nameVar}"`)),
      look: together.pick(pack.archetypes).look,
      lookSeed: together.int(0, 0x7fffffff),
    };
  }

  const brokenRules = [...new Set(scenarios.flatMap((scenario) => scenario.breaks))].filter((ruleId) =>
    activeRules.includes(ruleId),
  );
  const moodWeights = brokenRules.length > 0 ? pack.mood.guilty : pack.mood.innocent;
  draft.mood = script.weighted([0, 1, 2, 3], (level) => moodWeights[level] ?? 0);

  const run = (list: readonly ScenarioDef[]) => {
    for (const mutation of list.flatMap(({ ops }) => ops)) apply(mutation, draft, pack, script);
  };
  const afterPacking = baseline.afterPacking ?? {};
  const aboutTheBag = ({ ops }: ScenarioDef) =>
    ops.some((op) => 'setField' in op && afterPacking[op.setField.doc]?.[op.setField.field] !== undefined);
  const violations = scenarios.filter(({ kind }) => kind === 'violation');
  // Decoys first: a violation may rely on being the last word.
  run(scenarios.filter(({ kind }) => kind === 'decoy'));
  // The companion agrees with whatever the papers say by now.
  for (const [question, expr] of Object.entries(company?.answers ?? {})) {
    draft.answers[question] = { claim: compute(expr, draft, pack, together) };
  }
  run(violations.filter((scenario) => !aboutTheBag(scenario)));
  // Nothing is added to the bag from here on, so now it can be described.
  for (const [doc, fields] of Object.entries(afterPacking)) {
    for (const [field, expr] of Object.entries(fields)) {
      (draft.documents[doc] ??= {})[field] = compute(expr, draft, pack, person);
    }
  }
  run(violations.filter(aboutTheBag));

  const items = script.fork('packing').shuffle(draft.items);
  draft.items.splice(0, draft.items.length, ...items);

  return finish(
    pack,
    draft,
    {
      id: request.id,
      day,
      rules: activeRules,
      companion,
      archetypeId: archetype.id,
      storyId: null,
      name: String(need(draft.vars[baseline.nameVar], `variable "${baseline.nameVar}"`)),
      look: archetype.look,
      lookSeed: person.int(0, 0x7fffffff),
      greeting: { text: deck.draw(`hello.${archetype.id}`, archetype.greetings), params: {} },
      answers: rephrase(pack, draft, day, speak(pack, draft, deck), deck, root.fork('phrasing')),
      tells: showTells(pack, draft, day, activeRules, script.fork('tells')),
    },
    event,
    scenarios.map((scenario) => scenario.id),
    brokenRules,
  );
}

/** Builds a hand-written person. Judged by exactly the same rules as everybody else. */
export function buildStoryCase(
  pack: ContentPack,
  story: StoryDef,
  request: Pick<CaseRequest, 'id' | 'day' | 'seed' | 'activeRules' | 'deck'> & {
    /** How earlier story people were judged. */
    readonly past: Readonly<Record<string, boolean>>;
  },
): GameCase {
  const rng = createRng(request.seed);
  const draft: Draft = {
    vars: {},
    world: worldOn(pack, request.day),
    pools: pack.pools,
    documents: {},
    items: [...story.items],
    answers: {},
    mood: story.mood,
  };
  for (const [doc, fields] of Object.entries(story.documents)) {
    draft.documents[doc] = Object.fromEntries(
      Object.entries(fields).map(([field, expr]) => [field, compute(expr, draft, pack, rng)]),
    );
  }
  for (const [question, { claim, line }] of Object.entries(story.answers)) {
    draft.answers[question] = { claim: compute(claim, draft, pack, rng), line };
  }
  const { sequel } = story;
  const greeting = sequel && sequel.of in request.past ? sequel[request.past[sequel.of] ? 'good' : 'bad'] : story.greeting;
  const answers = speak(pack, draft, request.deck);
  answers[pack.mood.question] = { text: story.moodLine, params: {} };
  return finish(
    pack,
    draft,
    {
      id: request.id,
      day: request.day,
      rules: request.activeRules,
      companion: story.companion ?? null,
      archetypeId: story.archetype,
      storyId: story.id,
      name: story.name,
      look: story.look,
      lookSeed: 7,
      greeting: { text: greeting, params: {} },
      answers,
      tells: {},
    },
    null,
    [],
    story.breaks.filter((ruleId) => request.activeRules.includes(ruleId)),
  );
}

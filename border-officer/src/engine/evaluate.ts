import type {
  CaseItem,
  Clue,
  Condition,
  ContentPack,
  Evidence,
  Finding,
  ItemDef,
  ItemFilter,
  Operand,
  Ref,
  RuleDef,
  Value,
} from './types';

interface Context {
  readonly pack: ContentPack;
  readonly evidence: Evidence;
  readonly brokenTags: ReadonlySet<string>;
}

interface Outcome {
  readonly met: boolean;
  readonly clues: readonly Clue[];
}

const NOT_MET: Outcome = { met: false, clues: [] };

export function sameValue(a: Value, b: Value): boolean {
  if (Array.isArray(a) && Array.isArray(b)) {
    return a.length === b.length && a.every((entry, index) => entry === b[index]);
  }
  return a === b;
}

function readRef(ref: Ref, context: Context): { value: Value; clue: Clue } | null {
  const { evidence, pack } = context;
  if ('doc' in ref) {
    const value = evidence.documents[ref.doc]?.[ref.field];
    if (value === undefined) return null;
    return { value, clue: { kind: 'field', doc: ref.doc, field: ref.field, value } };
  }
  if ('answer' in ref) {
    const value = evidence.answers[ref.answer];
    if (value === undefined) return null;
    return { value, clue: { kind: 'answer', question: ref.answer, value } };
  }
  if ('world' in ref) {
    const value = evidence.world[ref.world];
    if (value === undefined) return null;
    return { value, clue: { kind: 'world', key: ref.world, value } };
  }
  const key = readRef(ref.key, context);
  const value = key ? pack.tables[ref.lookup]?.[String(key.value)] : undefined;
  if (!key || value === undefined) return null;
  return { value, clue: { kind: 'lookup', table: ref.lookup, key: key.value, value } };
}

/** Number of things in a bag, counting every copy. */
export function countPieces(items: readonly CaseItem[]): number {
  return items.reduce((sum, { qty }) => sum + qty, 0);
}

function readOperand(operand: Operand, context: Context): { value: Value; clue: Clue | null } | null {
  if ('pieces' in operand) {
    const value = countPieces(context.evidence.items);
    return { value, clue: { kind: 'pieces', value } };
  }
  return 'value' in operand ? { value: operand.value, clue: null } : readRef(operand, context);
}

export function findItem(pack: ContentPack, itemId: string): ItemDef {
  const item = pack.items.find((entry) => entry.id === itemId);
  if (!item) throw new Error(`Unknown item "${itemId}"`);
  return item;
}

function matchItems(filter: ItemFilter, context: Context): Clue[] {
  const { notListedIn } = filter;
  const listed = notListedIn
    ? context.evidence.documents[notListedIn.doc]?.[notListedIn.field]
    : undefined;
  return context.evidence.items
    .filter((entry) => {
      if (filter.tag !== undefined && !findItem(context.pack, entry.itemId).tags.includes(filter.tag)) return false;
      if (filter.hidden !== undefined && entry.hidden !== filter.hidden) return false;
      if (filter.minQty !== undefined && entry.qty < filter.minQty) return false;
      if (notListedIn && Array.isArray(listed) && listed.includes(entry.itemId)) return false;
      return true;
    })
    .map((entry) => ({ kind: 'item', ...entry, ...(notListedIn ? { missingFrom: notListedIn } : {}) }));
}

function check(condition: Condition, context: Context): Outcome {
  if ('all' in condition) {
    const parts = condition.all.map((part) => check(part, context));
    return parts.every((part) => part.met) ? { met: true, clues: parts.flatMap((part) => part.clues) } : NOT_MET;
  }
  if ('any' in condition) {
    const parts = condition.any.map((part) => check(part, context)).filter((part) => part.met);
    return parts.length > 0 ? { met: true, clues: parts.flatMap((part) => part.clues) } : NOT_MET;
  }
  if ('not' in condition) return { met: !check(condition.not, context).met, clues: [] };
  if ('ruleBroken' in condition) return { met: context.brokenTags.has(condition.ruleBroken), clues: [] };
  if ('hasItem' in condition) {
    const clues = matchItems(condition.hasItem, context);
    return { met: clues.length > 0, clues };
  }
  if ('lacksItem' in condition) {
    const met = matchItems({ tag: condition.lacksItem }, context).length === 0;
    return met ? { met, clues: [{ kind: 'absent', tag: condition.lacksItem }] } : NOT_MET;
  }

  const [leftOperand, comparator, rightOperand] = condition.compare;
  const left = readOperand(leftOperand, context);
  const right = readOperand(rightOperand, context);
  // Missing information is never held against anyone.
  if (!left || !right) return NOT_MET;
  const met =
    comparator === 'eq'
      ? sameValue(left.value, right.value)
      : comparator === 'neq'
        ? !sameValue(left.value, right.value)
        : typeof left.value === 'number' && typeof right.value === 'number'
          ? comparator === 'lt'
            ? left.value < right.value
            : left.value > right.value
          : false;
  if (!met) return NOT_MET;
  return { met, clues: [left.clue, right.clue].filter((clue) => clue !== null) };
}

function dependsOnRules(condition: Condition): boolean {
  if ('all' in condition) return condition.all.some(dependsOnRules);
  if ('any' in condition) return condition.any.some(dependsOnRules);
  if ('not' in condition) return dependsOnRules(condition.not);
  return 'ruleBroken' in condition;
}

export function findRule(pack: ContentPack, ruleId: string): RuleDef {
  const rule = pack.rules.find((entry) => entry.id === ruleId);
  if (!rule) throw new Error(`Unknown rule "${ruleId}"`);
  return rule;
}

function brokenTags(pack: ContentPack, findings: readonly Finding[]): Set<string> {
  return new Set(findings.flatMap((finding) => findRule(pack, finding.ruleId).tags));
}

/** Checks the active rules against what the player can see. Knows nothing about the case's truth. */
export function findViolations(pack: ContentPack, evidence: Evidence, activeRules: readonly string[]): Finding[] {
  const rules = pack.rules.filter((rule) => activeRules.includes(rule.id));
  const run = (subset: readonly RuleDef[], tags: ReadonlySet<string>): Finding[] =>
    subset.flatMap((rule) => {
      const outcome = check(rule.brokenWhen, { pack, evidence, brokenTags: tags });
      return outcome.met ? [{ ruleId: rule.id, decision: rule.decision, clues: outcome.clues }] : [];
    });

  const direct = run(
    rules.filter((rule) => !dependsOnRules(rule.brokenWhen)),
    new Set(),
  );
  const derived = run(
    rules.filter((rule) => dependsOnRules(rule.brokenWhen)),
    brokenTags(pack, direct),
  );
  return [...direct, ...derived];
}

/** The decision for a person who broke no rule. */
export function defaultDecision(pack: ContentPack): string {
  return pack.decisions.reduce((mildest, entry) => (entry.severity < mildest.severity ? entry : mildest)).id;
}

/** Of several decisions, the most severe one wins. */
export function heaviestDecision(pack: ContentPack, decisions: readonly string[]): string {
  return pack.decisions
    .filter((entry) => decisions.includes(entry.id))
    .reduce((heaviest, entry) => (entry.severity > heaviest.severity ? entry : heaviest), {
      id: defaultDecision(pack),
      severity: -Infinity,
    }).id;
}

/** Checks a single condition that is not a rule, e.g. whether an answer is a lie. */
export function holds(
  pack: ContentPack,
  condition: Condition,
  evidence: Evidence,
  activeRules: readonly string[],
): boolean {
  const findings = findViolations(pack, evidence, activeRules);
  return check(condition, { pack, evidence, brokenTags: brokenTags(pack, findings) }).met;
}

export interface Solution {
  readonly decision: string;
  readonly findings: readonly Finding[];
  /** The person said or showed something untrue. */
  readonly lied: boolean;
}

/** Solves a case the way a careful player would: from visible evidence and today's rules. */
export function solve(pack: ContentPack, evidence: Evidence, activeRules: readonly string[]): Solution {
  const findings = findViolations(pack, evidence, activeRules);
  return {
    findings,
    decision: heaviestDecision(
      pack,
      findings.map((finding) => finding.decision),
    ),
    lied: check(pack.deception, { pack, evidence, brokenTags: brokenTags(pack, findings) }).met,
  };
}

/** Every decision that could be defended with the visible evidence. A fair case has exactly one. */
export function defensibleDecisions(
  pack: ContentPack,
  evidence: Evidence,
  activeRules: readonly string[],
): string[] {
  const findings = findViolations(pack, evidence, activeRules);
  const severityOf = (id: string) => pack.decisions.find((entry) => entry.id === id)?.severity ?? 0;
  if (findings.length === 0) return [defaultDecision(pack)];
  const top = Math.max(...findings.map((finding) => severityOf(finding.decision)));
  return pack.decisions
    .filter((entry) => entry.severity === top && findings.some((finding) => finding.decision === entry.id))
    .map((entry) => entry.id);
}

/** Whether a condition compares something with this value of the world. */
export function asksForWorld(condition: Condition, key: string): boolean {
  if ('all' in condition) return condition.all.some((part) => asksForWorld(part, key));
  if ('any' in condition) return condition.any.some((part) => asksForWorld(part, key));
  if ('not' in condition) return asksForWorld(condition.not, key);
  return 'compare' in condition && condition.compare.some((side) => typeof side === 'object' && 'world' in side && side.world === key);
}

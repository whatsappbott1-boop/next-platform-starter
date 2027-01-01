import type { Condition, ContentPack, Operand, Ref, ValueExpr } from './types';

function duplicates(ids: readonly string[]): string[] {
  return ids.filter((id, index) => ids.indexOf(id) !== index);
}

/**
 * Finds mistakes in a content pack: broken references, duplicate ids, impossible days.
 * Run it in a test for every game built on the engine.
 */
export function validateContent(pack: ContentPack): string[] {
  const problems: string[] = [];
  const expect = (ok: boolean, message: string) => {
    if (!ok) problems.push(message);
  };

  const ids = (list: readonly { readonly id: string }[]) => list.map((entry) => entry.id);
  const ruleIds = new Set(ids(pack.rules));
  const itemIds = new Set(ids(pack.items));
  const decisionIds = new Set(ids(pack.decisions));
  const questionIds = new Set(ids(pack.questions));
  const itemTags = new Set(pack.items.flatMap((item) => item.tags));
  const ruleTags = new Set(pack.rules.flatMap((rule) => rule.tags));
  const fields = new Set(pack.documents.flatMap((doc) => doc.fields.map((field) => `${doc.id}.${field.id}`)));

  for (const [name, list] of Object.entries({
    decision: pack.decisions,
    document: pack.documents,
    item: pack.items,
    question: pack.questions,
    rule: pack.rules,
    archetype: pack.archetypes,
    scenario: pack.scenarios,
    story: pack.stories,
    upgrade: pack.upgrades,
    'guide step': pack.guide,
    event: pack.events.list,
    'chief order': pack.orders.list,
    difficulty: pack.difficulties,
    paint: pack.paints,
    circular: pack.circulars,
    decoration: pack.decorations,
  })) {
    for (const id of duplicates(ids(list))) problems.push(`Duplicate ${name} "${id}"`);
  }
  expect(
    new Set(pack.decisions.map((entry) => entry.severity)).size === pack.decisions.length,
    'Two decisions share a severity, so the correct one would be ambiguous',
  );

  const checkField = (doc: string, field: string, where: string) =>
    expect(fields.has(`${doc}.${field}`), `${where}: unknown field "${doc}.${field}"`);
  const checkRef = (ref: Ref, where: string): void => {
    if ('doc' in ref) checkField(ref.doc, ref.field, where);
    else if ('answer' in ref) expect(questionIds.has(ref.answer), `${where}: unknown question "${ref.answer}"`);
    else if ('world' in ref) expect(ref.world in pack.world, `${where}: unknown world value "${ref.world}"`);
    else {
      expect(ref.lookup in pack.tables, `${where}: unknown table "${ref.lookup}"`);
      checkRef(ref.key, where);
    }
  };
  const checkOperand = (operand: Operand, where: string) => {
    if (!('value' in operand) && !('pieces' in operand)) checkRef(operand, where);
  };
  const checkCondition = (condition: Condition, where: string): void => {
    if ('all' in condition) condition.all.forEach((part) => checkCondition(part, where));
    else if ('any' in condition) condition.any.forEach((part) => checkCondition(part, where));
    else if ('not' in condition) checkCondition(condition.not, where);
    else if ('ruleBroken' in condition)
      expect(ruleTags.has(condition.ruleBroken), `${where}: no rule is tagged "${condition.ruleBroken}"`);
    else if ('hasItem' in condition) {
      const { tag, notListedIn } = condition.hasItem;
      if (tag !== undefined) expect(itemTags.has(tag), `${where}: no item is tagged "${tag}"`);
      if (notListedIn) checkField(notListedIn.doc, notListedIn.field, where);
    } else if ('lacksItem' in condition) {
      expect(itemTags.has(condition.lacksItem), `${where}: no item is tagged "${condition.lacksItem}"`);
    } else {
      checkOperand(condition.compare[0], where);
      checkOperand(condition.compare[2], where);
    }
  };
  const varNames = new Set(['item', 'claim', ...[...pack.baseline.vars, ...(pack.company?.vars ?? [])].map(([name]) => name)]);
  const checkExpr = (expr: ValueExpr, where: string): void => {
    if ('var' in expr) expect(varNames.has(expr.var), `${where}: unknown variable "${expr.var}"`);
    else if ('world' in expr) expect(expr.world in pack.world, `${where}: unknown world value "${expr.world}"`);
    else if ('field' in expr) checkField(expr.field.doc, expr.field.field, where);
    else if ('pick' in expr)
      expect(expr.pick === 'archetypePurposes' || expr.pick in pack.pools, `${where}: unknown pool "${expr.pick}"`);
    else if ('pickOther' in expr) {
      expect((pack.pools[expr.pickOther]?.length ?? 0) > 1, `${where}: pool "${expr.pickOther}" is too small`);
      checkExpr(expr.than, where);
    } else if ('sum' in expr) expr.sum.forEach((part) => checkExpr(part, where));
    else if ('join' in expr) expr.join.forEach((part) => checkExpr(part, where));
    else if ('lookup' in expr) {
      expect(expr.lookup in pack.tables, `${where}: unknown table "${expr.lookup}"`);
      checkExpr(expr.key, where);
    }
  };

  for (const rule of pack.rules) {
    expect(decisionIds.has(rule.decision), `Rule "${rule.id}": unknown decision "${rule.decision}"`);
    checkCondition(rule.brokenWhen, `Rule "${rule.id}"`);
  }
  checkCondition(pack.deception, 'Deception');

  for (const [name, expr] of pack.baseline.vars) checkExpr(expr, `Baseline variable "${name}"`);
  for (const [doc, docFields] of Object.entries(pack.baseline.documents)) {
    for (const [field, expr] of Object.entries(docFields)) {
      checkField(doc, field, 'Baseline');
      checkExpr(expr, `Baseline ${doc}.${field}`);
    }
  }
  if (pack.company) {
    for (const [name, expr] of pack.company.vars) checkExpr(expr, `Company variable "${name}"`);
    for (const [doc, docFields] of Object.entries(pack.company.documents)) {
      for (const [field, expr] of Object.entries(docFields)) {
        checkField(doc, field, 'Company');
        checkExpr(expr, `Company ${doc}.${field}`);
      }
    }
  }
  for (const { id, roundabout } of pack.questions) {
    if (!roundabout) continue;
    checkExpr(roundabout.value, `Roundabout answer to "${id}"`);
    expect(roundabout.lines.length > 0, `Roundabout answer to "${id}": nothing to say`);
  }
  for (const { id, severity } of pack.decisions) {
    expect((pack.reactions.right[id]?.length ?? 0) > 0, `Reactions: nobody has anything to say about "${id}"`);
    expect(severity === 0 || pack.reactions.wronged.length > 0, `Reactions: innocent people take "${id}" in silence`);
  }
  for (const kind of ['slipped', 'lenient', 'harsh'] as const) expect(pack.reactions[kind].length > 0, `Reactions: no lines for "${kind}"`);
  for (const { id, remarks } of pack.items) expect(remarks.length > 0, `Item "${id}": its owner has nothing to say about it`);
  const inCompany = new Set(Object.keys(pack.company?.answers ?? {}));
  for (const question of pack.questions) {
    if (question.id === pack.mood.question || inCompany.has(question.id)) continue;
    expect(question.id in pack.baseline.answers, `Question "${question.id}" has no baseline answer`);
  }

  for (const archetype of pack.archetypes) {
    for (const itemId of archetype.items) {
      const item = pack.items.find((entry) => entry.id === itemId);
      expect(item !== undefined, `Archetype "${archetype.id}": unknown item "${itemId}"`);
      expect(
        item?.tags.includes(pack.baseline.safeTag) ?? false,
        `Archetype "${archetype.id}": "${itemId}" is regulated, so an innocent person could break a rule by accident`,
      );
    }
    const most = Math.max(...[...pack.days, pack.afterLastDay].map((day) => day.itemCount[1]));
    expect(archetype.items.length >= most, `Archetype "${archetype.id}" has fewer than ${most} items`);
  }

  for (const scenario of pack.scenarios) {
    const where = `Scenario "${scenario.id}"`;
    for (const ruleId of [...scenario.breaks, ...scenario.needs, ...scenario.unless, ...(scenario.about ? [scenario.about] : [])]) {
      expect(ruleIds.has(ruleId), `${where}: unknown rule "${ruleId}"`);
    }
    expect(
      (scenario.kind === 'violation') === scenario.breaks.length > 0,
      `${where}: violations must break a rule and decoys must not`,
    );
    for (const op of scenario.ops) {
      if ('setField' in op) {
        checkField(op.setField.doc, op.setField.field, where);
        checkExpr(op.to, where);
      } else if ('setAnswer' in op) {
        expect(questionIds.has(op.setAnswer), `${where}: unknown question "${op.setAnswer}"`);
        checkExpr(op.to, where);
      } else if ('addItem' in op) {
        expect(itemTags.has(op.addItem), `${where}: no item is tagged "${op.addItem}"`);
        if (op.coveredBy) checkField(op.coveredBy.doc, op.coveredBy.field, where);
      } else if ('removeItem' in op) {
        expect(itemTags.has(op.removeItem), `${where}: no item is tagged "${op.removeItem}"`);
      } else if ('listItem' in op) {
        expect(itemTags.has(op.listItem), `${where}: no item is tagged "${op.listItem}"`);
        checkField(op.in.doc, op.in.field, where);
      }
    }
  }

  for (const [question, lie] of Object.entries(pack.tells.lies)) {
    expect(questionIds.has(question), `Tells: unknown question "${question}"`);
    checkCondition(lie, 'Tells');
  }
  for (const circular of pack.circulars) {
    for (const ruleId of [...(circular.suspends ?? []), ...(circular.focus ? [circular.focus] : [])]) {
      expect(ruleIds.has(ruleId), `Circular "${circular.id}": unknown rule "${ruleId}"`);
    }
    expect(
      circular.focus === undefined || !circular.suspends?.includes(circular.focus),
      `Circular "${circular.id}" suspends the rule it is about`,
    );
  }
  for (const event of pack.events.list) {
    const where = `Event "${event.id}"`;
    for (const ruleId of event.suspends) expect(ruleIds.has(ruleId), `${where}: unknown rule "${ruleId}"`);
    // A rule that needs hidden evidence would make people guilty of something nobody can see.
    const needsHidden = (condition: Condition): boolean => {
      if ('all' in condition) return condition.all.some(needsHidden);
      if ('any' in condition) return condition.any.some(needsHidden);
      if ('not' in condition) return needsHidden(condition.not);
      if ('ruleBroken' in condition)
        return pack.rules.some(
          (rule) => !event.suspends.includes(rule.id) && rule.tags.includes(condition.ruleBroken) && needsHidden(rule.brokenWhen),
        );
      const { bag, document } = event.hides;
      if ('lacksItem' in condition) return bag === true;
      if ('hasItem' in condition)
        return bag === true || (document !== undefined && condition.hasItem.notListedIn?.doc === document);
      return [condition.compare[0], condition.compare[2]].some(
        (operand) => ('pieces' in operand && bag === true) || ('doc' in operand && operand.doc === document),
      );
    };
    for (const rule of pack.rules) {
      expect(
        event.suspends.includes(rule.id) || !needsHidden(rule.brokenWhen),
        `${where} hides the evidence for rule "${rule.id}" without suspending it`,
      );
    }
  }
  for (const order of pack.orders.list) {
    const where = `Chief order "${order.id}"`;
    expect(decisionIds.has(order.wants), `${where}: unknown decision "${order.wants}"`);
    expect(
      order.story === undefined || pack.stories.some(({ id }) => id === order.story),
      `${where}: unknown story "${order.story ?? ''}"`,
    );
  }
  for (const id of duplicates(pack.orders.list.map(({ day }) => String(day)))) problems.push(`Two chief orders on day ${id}`);
  for (const question of Object.keys(pack.tells.lies)) {
    expect((pack.pressing.slips[question]?.length ?? 0) > 0, `Pressing: nothing to say when caught lying about "${question}"`);
  }
  for (const part of ['wall', 'floor'] as const) {
    expect(
      pack.paints.some((paint) => paint.part === part && paint.cost === 0),
      `No free paint for the ${part}`,
    );
  }
  expect(pack.difficulties.length > 0, 'There is no difficulty');
  for (const { day, slot, story } of pack.visits) {
    expect(day > pack.days.length, `Visit of "${story}" on day ${day}: use the day itself for written days`);
    expect(slot >= 0 && slot < pack.economy.casesPerShift, `Visit of "${story}": slot ${slot} does not exist`);
    expect(
      pack.stories.some((entry) => entry.id === story),
      `Visit on day ${day}: unknown story "${story}"`,
    );
  }

  for (const story of pack.stories) {
    const where = `Story "${story.id}"`;
    if (story.sequel) {
      const { of } = story.sequel;
      expect(
        pack.stories.some((entry) => entry.id === of && !entry.sequel),
        `${where}: is the sequel of unknown story "${of}"`,
      );
    }
    expect(
      pack.archetypes.some((archetype) => archetype.id === story.archetype),
      `${where}: unknown archetype "${story.archetype}"`,
    );
    for (const { itemId } of story.items) expect(itemIds.has(itemId), `${where}: unknown item "${itemId}"`);
    for (const ruleId of story.breaks) expect(ruleIds.has(ruleId), `${where}: unknown rule "${ruleId}"`);
    for (const question of pack.questions) {
      if (question.id !== pack.mood.question && (story.companion || !inCompany.has(question.id)))
        expect(question.id in story.answers, `${where}: no answer to "${question.id}"`);
    }
  }

  pack.days.forEach((day, index) => {
    expect(day.day === index + 1, `Day ${day.day} is out of order`);
    if (day.newRule) expect(ruleIds.has(day.newRule), `Day ${day.day}: unknown rule "${day.newRule}"`);
    for (const { slot, story } of day.fixed) {
      expect(slot >= 0 && slot < pack.economy.casesPerShift, `Day ${day.day}: slot ${slot} does not exist`);
      expect(
        pack.stories.some((entry) => entry.id === story),
        `Day ${day.day}: unknown story "${story}"`,
      );
    }
  });
  for (const id of duplicates(pack.days.flatMap((day) => (day.newRule ? [day.newRule] : [])))) {
    problems.push(`Rule "${id}" is introduced twice`);
  }
  for (const ruleId of ruleIds) {
    expect(
      pack.days.some((day) => day.newRule === ruleId),
      `Rule "${ruleId}" is never introduced`,
    );
  }
  for (const upgrade of pack.upgrades) {
    for (const { effect } of upgrade.levels) {
      for (const ruleId of effect.checks ?? [])
        expect(ruleIds.has(ruleId), `Upgrade "${upgrade.id}": unknown rule "${ruleId}"`);
      for (const tag of effect.detects ?? [])
        expect(itemTags.has(tag), `Upgrade "${upgrade.id}": no item is tagged "${tag}"`);
    }
  }
  return problems;
}

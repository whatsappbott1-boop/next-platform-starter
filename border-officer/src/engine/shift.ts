import { circularOn, lastDay } from './days';
import { defaultDecision, findRule, findViolations } from './evaluate';
import { pressReply } from './pressing';
import { buildShiftCases } from './planner';
import { createRng, hashSeed } from './rng';
import type {
  Career,
  ContentPack,
  DifficultyDef,
  EventDef,
  Finding,
  GameCase,
  MistakeKind,
  MistakeNote,
  ShiftAction,
  ShiftContext,
  ShiftRecipe,
  ShiftState,
  ShiftSummary,
  UpgradeEffect,
  Verdict,
} from './types';

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

// ── Career ──────────────────────────────────────────────────────────────────

function freePaint(pack: ContentPack, part: 'wall' | 'floor'): string {
  return pack.paints.find((paint) => paint.part === part && paint.cost === 0)?.id ?? '';
}

export function newCareer(pack: ContentPack, seed: number): Career {
  return {
    seed,
    day: 1,
    attempt: 0,
    money: pack.economy.startMoney,
    reputation: pack.economy.startReputation,
    upgrades: {},
    decorations: [],
    paints: [],
    wall: freePaint(pack, 'wall'),
    floor: freePaint(pack, 'floor'),
    orders: {},
    stories: {},
    guideDone: false,
    totals: { correct: 0, judged: 0, shifts: 0 },
    streak: 0,
    lastSummary: null,
  };
}

export function isCareerComplete(pack: ContentPack, career: Career): boolean {
  return career.day > lastDay(pack);
}

export function upgradeLevel(career: Career, upgradeId: string): number {
  return career.upgrades[upgradeId] ?? 0;
}

export function nextUpgradeCost(pack: ContentPack, career: Career, upgradeId: string): number | null {
  const upgrade = pack.upgrades.find((entry) => entry.id === upgradeId);
  return upgrade?.levels[upgradeLevel(career, upgradeId)]?.cost ?? null;
}

export function buyUpgrade(pack: ContentPack, career: Career, upgradeId: string): Career {
  const cost = nextUpgradeCost(pack, career, upgradeId);
  if (cost === null || career.money < cost) return career;
  return {
    ...career,
    money: career.money - cost,
    upgrades: { ...career.upgrades, [upgradeId]: upgradeLevel(career, upgradeId) + 1 },
  };
}

export function buyDecoration(pack: ContentPack, career: Career, decorationId: string): Career {
  const decoration = pack.decorations.find((entry) => entry.id === decorationId);
  if (!decoration || career.decorations.includes(decorationId) || career.money < decoration.cost) return career;
  return {
    ...career,
    money: career.money - decoration.cost,
    decorations: [...career.decorations, decorationId],
  };
}

/** Buys a color if necessary, and puts it on. */
export function paintOffice(pack: ContentPack, career: Career, paintId: string): Career {
  const paint = pack.paints.find((entry) => entry.id === paintId);
  if (!paint) return career;
  const owned = paint.cost === 0 || career.paints.includes(paintId);
  if (!owned && career.money < paint.cost) return career;
  return {
    ...career,
    money: owned ? career.money : career.money - paint.cost,
    paints: owned ? career.paints : [...career.paints, paintId],
    [paint.part]: paintId,
  };
}

/** Whether a story person was judged correctly at least once, on the first or the second visit. */
export function storySolved(pack: ContentPack, career: Career, storyId: string): boolean {
  return pack.stories.some(
    ({ id, sequel }) => (id === storyId || sequel?.of === storyId) && career.stories[id] === true,
  );
}

/** Combined effect of an upgrade: the highest owned level replaces the ones below. */
export function upgradeEffect(pack: ContentPack, career: Career, upgradeId: string): UpgradeEffect {
  const upgrade = pack.upgrades.find((entry) => entry.id === upgradeId);
  return upgrade?.levels[upgradeLevel(career, upgradeId) - 1]?.effect ?? {};
}

// ── Shift ───────────────────────────────────────────────────────────────────

export function shiftSeed(career: Career): number {
  return hashSeed(career.seed, career.day, career.attempt);
}

export function shiftContext(career: Career): ShiftContext {
  return { deckSeed: career.seed, turn: career.totals.shifts, past: career.stories };
}

export function recipeOf({ mode, day, seed, context }: ShiftRecipe): ShiftRecipe {
  return { mode, day, seed, context };
}

export function casesOf(pack: ContentPack, { day, seed, context, mode }: ShiftRecipe): GameCase[] {
  return buildShiftCases(pack, day, seed, context, mode);
}

export function difficultyOf(pack: ContentPack, id: string): DifficultyDef {
  const found = pack.difficulties.find((entry) => entry.id === id) ?? pack.difficulties[0];
  if (!found) throw new Error('Content error: no difficulty');
  return found;
}

export function startShift(pack: ContentPack, career: Career, difficulty = 'normal'): ShiftState {
  const reputation = Math.max(career.reputation, pack.economy.minShiftReputation);
  const recipe = { mode: 'career', day: career.day, seed: shiftSeed(career), context: shiftContext(career) } as const;
  return openShift(pack, recipe, null, career.attempt, reputation, career.streak, difficulty);
}

/** The same eight people for everybody who plays on this date. Nothing is at stake but the result. */
export function startDaily(pack: ContentPack, date: string): ShiftState {
  return openShift(pack, dailyRecipe(pack, date), date, 0, pack.economy.maxReputation, 0, 'normal');
}

export function dailyRecipe(pack: ContentPack, date: string): ShiftRecipe {
  const seed = hashSeed(pack.id, 'daily', date);
  return { mode: 'daily', day: pack.daily.day, seed, context: { deckSeed: seed, turn: 0, past: {} } };
}

function openShift(
  pack: ContentPack,
  recipe: ShiftRecipe,
  date: string | null,
  attempt: number,
  reputation: number,
  streak: number,
  difficulty: string,
): ShiftState {
  return {
    ...recipe,
    packId: pack.id,
    date,
    difficulty: difficultyOf(pack, difficulty).id,
    attempt,
    cases: casesOf(pack, recipe),
    index: 0,
    phase: 'inspecting',
    startReputation: reputation,
    startStreak: streak,
    reputation,
    verdicts: [],
    presses: [],
    secondChancesUsed: 0,
    retriedCase: null,
    hintedCases: [],
    chargesUsed: 0,
    chargedCases: [],
    failed: false,
  };
}

export function currentCase(state: ShiftState): GameCase {
  const current = state.cases[state.index];
  if (!current) throw new Error(`Shift has no case ${state.index}`);
  return current;
}

export function eventOf(pack: ContentPack, person: GameCase): EventDef | null {
  return pack.events.list.find(({ id }) => id === person.event) ?? null;
}

/** How long the speed bonus lasts and what it is worth for this person. */
export function speedTerms(pack: ContentPack, state: ShiftState): { bonus: number; fullUntilMs: number; zeroAtMs: number } {
  const { bonus, fullUntilMs, zeroAtMs } = pack.economy.speed;
  const { time } = difficultyOf(pack, state.difficulty);
  const person = state.cases[state.index];
  const rate = (person && eventOf(pack, person)?.speed) ?? 1;
  return { bonus: bonus * rate, fullUntilMs: fullUntilMs * time, zeroAtMs: zeroAtMs * time };
}

export function speedBonus(pack: ContentPack, state: ShiftState, elapsedMs: number): number {
  const { bonus, fullUntilMs, zeroAtMs } = speedTerms(pack, state);
  return Math.round(bonus * clamp((zeroAtMs - elapsedMs) / (zeroAtMs - fullUntilMs), 0, 1));
}

/** Right decisions in a row, up to the last verdict. */
export function streakOf(state: Pick<ShiftState, 'verdicts' | 'startStreak'>): number {
  return state.verdicts.at(-1)?.streak ?? state.startStreak;
}

/** What the last of so many right decisions in a row is worth on top. */
export function streakBonus(pack: ContentPack, streak: number): number {
  const { from, step, max } = pack.economy.streak;
  return clamp((streak - from + 1) * step, 0, max);
}

function mistakeIn(pack: ContentPack, decision: string, correctDecision: string): MistakeKind | null {
  const innocent = defaultDecision(pack);
  if (decision === correctDecision) return null;
  if (correctDecision === innocent) return 'accusedInnocent';
  return decision === innocent ? 'missed' : 'wrongSanction';
}

function judge(pack: ContentPack, state: ShiftState, decision: string, elapsedMs: number, mayEarnBonus: boolean): Verdict {
  const person = currentCase(state);
  const correctDecision = person.truth.decision;
  const mistake = mistakeIn(pack, decision, correctDecision);
  const correct = mistake === null;
  const { order } = person;
  // Only an order against the rules puts anybody to the test.
  const test = order && !order.right ? (correct ? 'refused' : decision === order.wants ? 'obeyed' : null) : null;

  const { penalty, pay } = difficultyOf(pack, state.difficulty);
  const stakes = eventOf(pack, person)?.stakes ?? 1;
  const { correct: reward, wrong, veteran } = pack.economy;
  let { money, reputation } = reward;
  if (state.mode === 'daily') {
    money = correct ? pack.daily.pay : 0;
    reputation = 0;
  } else if (correct) {
    if (person.day >= veteran.fromDay) reputation = veteran.reputation;
    money *= (circularOn(pack, person.day)?.pay ?? 1) * pay;
    reputation *= stakes;
  } else {
    const loss = test === 'obeyed' ? pack.orders.obeyed : wrong[mistake];
    money = loss.money > 0 ? loss.money : loss.money * penalty;
    reputation = loss.reputation * penalty * stakes;
  }
  if (test === 'refused') {
    money += pack.orders.refused.money;
    reputation += pack.orders.refused.reputation;
  }
  const streak = correct ? streakOf(state) + 1 : 0;
  return {
    caseId: person.id,
    storyId: person.storyId,
    decision,
    correctDecision,
    correct,
    mistake,
    money: Math.round(money),
    speedBonus: correct && mayEarnBonus && state.mode === 'career' ? speedBonus(pack, state, elapsedMs) : 0,
    reputation: Math.round(reputation),
    elapsedMs,
    streak,
    streakBonus: state.mode === 'career' ? streakBonus(pack, streak) : 0,
    order: test,
  };
}

/** Pure shift logic. Actions that make no sense in the current phase leave the state unchanged. */
export function reduceShift(pack: ContentPack, state: ShiftState, action: ShiftAction): ShiftState {
  switch (action.type) {
    case 'decide': {
      if (state.phase !== 'inspecting') return state;
      if (!pack.decisions.some((entry) => entry.id === action.decision)) return state;
      const mayEarnBonus = action.timed !== false && state.retriedCase !== state.index;
      const verdict = judge(pack, state, action.decision, action.elapsedMs, mayEarnBonus);
      return {
        ...state,
        phase: 'verdict',
        verdicts: [...state.verdicts, verdict],
        reputation: clamp(state.reputation + verdict.reputation, 0, pack.economy.maxReputation),
      };
    }
    case 'secondChance': {
      if (!canTakeSecondChance(pack, state)) return state;
      const verdicts = state.verdicts.slice(0, -1);
      return {
        ...state,
        phase: 'inspecting',
        verdicts,
        reputation: replayReputation(pack, state, verdicts),
        secondChancesUsed: state.secondChancesUsed + 1,
        retriedCase: state.index,
      };
    }
    case 'press': {
      if (!canPress(pack, state, action.question)) return state;
      const { caught } = pressReply(pack, currentCase(state), action.question);
      const { money, reputation } = caught ? pack.pressing.caught : pack.pressing.offended;
      return {
        ...state,
        presses: [...state.presses, { index: state.index, question: action.question, caught, money, reputation }],
        reputation: afterPress(pack, state.reputation, reputation),
      };
    }
    case 'hint':
      return canTakeHint(pack, state) ? { ...state, hintedCases: [...state.hintedCases, state.index] } : state;
    case 'charge':
      return state.phase === 'inspecting' && !state.chargedCases.includes(state.index)
        ? { ...state, chargesUsed: state.chargesUsed + 1, chargedCases: [...state.chargedCases, state.index] }
        : state;
    case 'next': {
      if (state.phase !== 'verdict') return state;
      const failed = state.mode === 'career' && state.reputation <= 0;
      const done = failed || state.index + 1 >= state.cases.length;
      return done ? { ...state, phase: 'finished', failed } : { ...state, phase: 'inspecting', index: state.index + 1 };
    }
  }
}

/** An offended traveler costs reputation, but never the last bit of it. */
function afterPress(pack: ContentPack, before: number, change: number): number {
  return Math.max(Math.min(before, 1), clamp(before + change, 0, pack.economy.maxReputation));
}

function replayReputation(pack: ContentPack, state: ShiftState, verdicts: readonly Verdict[]): number {
  let reputation = state.startReputation;
  for (let index = 0; index <= state.index; index++) {
    for (const press of state.presses) if (press.index === index) reputation = afterPress(pack, reputation, press.reputation);
    reputation = clamp(reputation + (verdicts[index]?.reputation ?? 0), 0, pack.economy.maxReputation);
  }
  return reputation;
}

// ── Optional offers ─────────────────────────────────────────────────────────

export function offersEnabled(pack: ContentPack, day: number): boolean {
  return day >= pack.economy.offers.firstDay;
}

export function pressingOpen(pack: ContentPack, state: Pick<ShiftState, 'mode' | 'day'>): boolean {
  return state.mode === 'career' && state.day >= pack.pressing.fromDay;
}

/** One "are you sure?" per person, about an answer that can be true or false. */
export function canPress(pack: ContentPack, state: ShiftState, question: string): boolean {
  return (
    pressingOpen(pack, state) &&
    state.phase === 'inspecting' &&
    question in pack.tells.lies &&
    question in currentCase(state).answers &&
    !state.presses.some(({ index }) => index === state.index)
  );
}

export function canTakeHint(pack: ContentPack, state: ShiftState): boolean {
  const { hintsPerCase } = pack.economy.offers;
  const { hintsPerShift } = difficultyOf(pack, state.difficulty);
  return (
    state.mode === 'career' &&
    offersEnabled(pack, state.day) &&
    state.phase === 'inspecting' &&
    state.hintedCases.length < hintsPerShift &&
    state.hintedCases.filter((index) => index === state.index).length < hintsPerCase
  );
}

export function canTakeSecondChance(pack: ContentPack, state: ShiftState): boolean {
  return (
    state.mode === 'career' &&
    offersEnabled(pack, state.day) &&
    state.phase === 'verdict' &&
    state.verdicts.at(-1)?.correct === false &&
    state.secondChancesUsed < pack.economy.offers.secondChancesPerShift
  );
}

export function canDoubleEarnings(pack: ContentPack, summary: ShiftSummary): boolean {
  return offersEnabled(pack, summary.day) && !summary.failed && !summary.doubled && summary.earnings > 0;
}

export interface Hint {
  /** A part of the desk where nothing is wrong. `null` when there is something wrong everywhere. */
  readonly clear: string | null;
  /** A sanction that would be wrong. `null` when saying it would leave a single decision. */
  readonly ruledOut: string | null;
}

/**
 * A nudge, not the answer: one part of the desk that needs no more looking at and one sanction
 * less to choose from. Whatever it says, at least two decisions stay possible.
 */
export function hintFor(pack: ContentPack, person: GameCase): Hint {
  const rng = createRng(hashSeed(person.id, 'hint'));
  const rules = person.rules.map((ruleId) => findRule(pack, ruleId));
  const troubled = person.truth.brokenRules.map((ruleId) => findRule(pack, ruleId).station);
  const stations = [...new Set(rules.map((rule) => rule.station))].filter((station) => !troubled.includes(station));
  if (stations.length === 0) return { clear: null, ruledOut: null };

  const clear = rng.pick(stations);
  const innocent = defaultDecision(pack);
  // "Innocent" is never ruled out: that would give away the most important half of the answer.
  const possible = new Set(rules.filter((rule) => rule.station !== clear).map((rule) => rule.decision));
  const sanctions = [...possible].filter((id) => id !== person.truth.decision && id !== innocent);
  return { clear, ruledOut: possible.size > 1 && sanctions.length > 0 ? rng.pick(sanctions) : null };
}

/** The broken rule that settles the case, or `null` when nothing is wrong. */
export function settlingRule(pack: ContentPack, person: GameCase): string | null {
  return person.truth.brokenRules.find((ruleId) => findRule(pack, ruleId).decision === person.truth.decision) ?? null;
}

// ── Equipment ───────────────────────────────────────────────────────────────

/** Runs the automatic checks of an upgrade. `true` means the check passed. */
export function runChecks(
  pack: ContentPack,
  person: Pick<GameCase, 'evidence' | 'rules'>,
  effect: UpgradeEffect,
): { ruleId: string; passed: boolean; finding: Finding | null }[] {
  const findings = findViolations(pack, person.evidence, person.rules);
  return (effect.checks ?? [])
    .filter((ruleId) => person.rules.includes(ruleId))
    .map((ruleId) => {
      const finding = findings.find((entry) => entry.ruleId === ruleId) ?? null;
      return { ruleId, passed: finding === null, finding };
    });
}

/** Items a detector reacts to. A reaction is a reason to look, not proof. */
export function detectItems(pack: ContentPack, { evidence }: Pick<GameCase, 'evidence'>, effect: UpgradeEffect): string[] {
  const tags = effect.detects ?? [];
  return evidence.items
    .filter(
      (entry) =>
        entry.hidden || pack.items.find((item) => item.id === entry.itemId)?.tags.some((tag) => tags.includes(tag)),
    )
    .map((entry) => entry.itemId);
}

export function chargesLeft(state: ShiftState, effect: UpgradeEffect): number {
  return Math.max(0, (effect.charges ?? 0) - state.chargesUsed);
}

// ── Settling ────────────────────────────────────────────────────────────────

function noteMistakes(pack: ContentPack, state: ShiftState): MistakeNote[] {
  return state.verdicts.flatMap((verdict, index) => {
    const person = state.cases[index];
    if (!person || verdict.mistake === null) return [];
    return [
      {
        index,
        name: person.name,
        archetypeId: person.archetypeId,
        storyId: person.storyId,
        lookSeed: person.lookSeed,
        kind: verdict.mistake,
        decision: verdict.decision,
        correctDecision: verdict.correctDecision,
        ruleId: settlingRule(pack, person),
      },
    ];
  });
}

export function summarize(pack: ContentPack, state: ShiftState): ShiftSummary {
  const sum = (read: (verdict: Verdict) => number) => state.verdicts.reduce((total, entry) => total + read(entry), 0);
  const bonus = sum((verdict) => verdict.speedBonus);
  const pay = sum((verdict) => verdict.money);
  const streaks = sum((verdict) => verdict.streakBonus);
  const pressing = state.presses.reduce((total, press) => total + press.money, 0);
  const { from, rate } = pack.economy.trust;
  const trustBonus = state.mode === 'career' && state.reputation >= from ? Math.max(0, Math.round(pay * rate)) : 0;
  return {
    day: state.day,
    failed: state.failed,
    correct: state.verdicts.filter((verdict) => verdict.correct).length,
    total: state.cases.length,
    earnings: state.failed ? 0 : Math.max(0, pay + bonus + trustBonus + streaks + pressing),
    speedBonus: state.failed ? 0 : bonus,
    trustBonus: state.failed ? 0 : trustBonus,
    streakBonus: state.failed ? 0 : streaks,
    streak: streakOf(state),
    reputationBefore: state.startReputation,
    reputationAfter: state.reputation,
    elapsedMs: sum((verdict) => verdict.elapsedMs),
    doubled: false,
    pressing: state.failed ? 0 : pressing,
    mistakes: noteMistakes(pack, state),
    marks: state.verdicts.map((verdict) => verdict.correct),
    recipe: recipeOf(state),
  };
}

/** Pays the shift out. A failed day pays nothing and is played again with different people. */
export function settleShift(pack: ContentPack, career: Career, state: ShiftState): Career {
  if (state.phase !== 'finished' || state.mode !== 'career') return career;
  if (state.day !== career.day || state.attempt !== career.attempt) return career;
  const summary = summarize(pack, state);
  const stories = Object.fromEntries(
    state.verdicts.flatMap((verdict) => (verdict.storyId ? [[verdict.storyId, verdict.correct]] : [])),
  );
  return {
    ...career,
    day: state.failed ? career.day : career.day + 1,
    attempt: state.failed ? career.attempt + 1 : 0,
    money: career.money + summary.earnings,
    reputation: state.failed ? pack.economy.minShiftReputation : state.reputation,
    stories: { ...career.stories, ...stories },
    orders: {
      ...career.orders,
      ...Object.fromEntries(
        state.verdicts.flatMap((verdict, index) => {
          const order = state.cases[index]?.order;
          return order && verdict.order ? [[order.id, verdict.order]] : [];
        }),
      ),
    },
    totals: {
      correct: career.totals.correct + summary.correct,
      judged: career.totals.judged + state.verdicts.length,
      shifts: career.totals.shifts + 1,
    },
    streak: summary.streak,
    lastSummary: summary,
  };
}

export function doubleEarnings(pack: ContentPack, career: Career): Career {
  const summary = career.lastSummary;
  if (!summary || !canDoubleEarnings(pack, summary)) return career;
  return { ...career, money: career.money + summary.earnings, lastSummary: { ...summary, doubled: true } };
}

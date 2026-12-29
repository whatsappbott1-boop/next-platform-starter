import { activeRules, circularOn, lastDay } from './days';
import { defaultDecision, findRule, findViolations } from './evaluate';
import { buildShiftCases, type ShiftContext } from './planner';
import { createRng, hashSeed } from './rng';
import type {
  Career,
  ContentPack,
  Evidence,
  Finding,
  GameCase,
  MistakeKind,
  MistakeNote,
  ShiftAction,
  ShiftState,
  ShiftSummary,
  UpgradeEffect,
  Verdict,
} from './types';

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

// ── Career ──────────────────────────────────────────────────────────────────

export function newCareer(pack: ContentPack, seed: number): Career {
  return {
    seed,
    day: 1,
    attempt: 0,
    money: pack.economy.startMoney,
    reputation: pack.economy.startReputation,
    upgrades: {},
    decorations: [],
    stories: {},
    guideDone: false,
    totals: { correct: 0, judged: 0, shifts: 0 },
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

export function startShift(pack: ContentPack, career: Career): ShiftState {
  const seed = shiftSeed(career);
  const reputation = Math.max(career.reputation, pack.economy.minShiftReputation);
  return {
    day: career.day,
    attempt: career.attempt,
    seed,
    cases: buildShiftCases(pack, career.day, seed, shiftContext(career)),
    index: 0,
    phase: 'inspecting',
    startReputation: reputation,
    reputation,
    verdicts: [],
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

export function speedBonus(pack: ContentPack, elapsedMs: number): number {
  const { bonus, fullUntilMs, zeroAtMs } = pack.economy.speed;
  return Math.round(bonus * clamp((zeroAtMs - elapsedMs) / (zeroAtMs - fullUntilMs), 0, 1));
}

function judge(pack: ContentPack, person: GameCase, decision: string, elapsedMs: number, mayEarnBonus: boolean): Verdict {
  const correctDecision = person.truth.decision;
  const innocent = defaultDecision(pack);
  const correct = decision === correctDecision;
  const mistake: MistakeKind | null = correct
    ? null
    : correctDecision === innocent
      ? 'accusedInnocent'
      : decision === innocent
        ? 'missed'
        : 'wrongSanction';
  const { correct: reward, wrong, veteran } = pack.economy;
  const change = mistake ? wrong[mistake] : person.day >= veteran.fromDay ? { ...reward, reputation: veteran.reputation } : reward;
  const rate = correct ? (circularOn(pack, person.day)?.pay ?? 1) : 1;
  return {
    caseId: person.id,
    storyId: person.storyId,
    decision,
    correctDecision,
    correct,
    mistake,
    money: Math.round(change.money * rate),
    speedBonus: correct && mayEarnBonus ? speedBonus(pack, elapsedMs) : 0,
    reputation: change.reputation,
    elapsedMs,
  };
}

/** Pure shift logic. Actions that make no sense in the current phase leave the state unchanged. */
export function reduceShift(pack: ContentPack, state: ShiftState, action: ShiftAction): ShiftState {
  switch (action.type) {
    case 'decide': {
      if (state.phase !== 'inspecting') return state;
      if (!pack.decisions.some((entry) => entry.id === action.decision)) return state;
      const mayEarnBonus = action.timed !== false && state.retriedCase !== state.index;
      const verdict = judge(pack, currentCase(state), action.decision, action.elapsedMs, mayEarnBonus);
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
        reputation: replayReputation(pack, state.startReputation, verdicts),
        secondChancesUsed: state.secondChancesUsed + 1,
        retriedCase: state.index,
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
      const failed = state.reputation <= 0;
      const done = failed || state.index + 1 >= state.cases.length;
      return done ? { ...state, phase: 'finished', failed } : { ...state, phase: 'inspecting', index: state.index + 1 };
    }
  }
}

function replayReputation(pack: ContentPack, start: number, verdicts: readonly Verdict[]): number {
  return verdicts.reduce((sum, entry) => clamp(sum + entry.reputation, 0, pack.economy.maxReputation), start);
}

// ── Optional offers ─────────────────────────────────────────────────────────

export function offersEnabled(pack: ContentPack, day: number): boolean {
  return day >= pack.economy.offers.firstDay;
}

export function canTakeHint(pack: ContentPack, state: ShiftState): boolean {
  const { hintsPerCase, hintsPerShift } = pack.economy.offers;
  return (
    offersEnabled(pack, state.day) &&
    state.phase === 'inspecting' &&
    state.hintedCases.length < hintsPerShift &&
    state.hintedCases.filter((index) => index === state.index).length < hintsPerCase
  );
}

export function canTakeSecondChance(pack: ContentPack, state: ShiftState): boolean {
  return (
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
  const rules = activeRules(pack, person.day).map((ruleId) => findRule(pack, ruleId));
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
  evidence: Evidence,
  day: number,
  effect: UpgradeEffect,
): { ruleId: string; passed: boolean; finding: Finding | null }[] {
  const active = activeRules(pack, day);
  const findings = findViolations(pack, evidence, active);
  return (effect.checks ?? [])
    .filter((ruleId) => active.includes(ruleId))
    .map((ruleId) => {
      const finding = findings.find((entry) => entry.ruleId === ruleId) ?? null;
      return { ruleId, passed: finding === null, finding };
    });
}

/** Items a detector reacts to. A reaction is a reason to look, not proof. */
export function detectItems(pack: ContentPack, evidence: Evidence, effect: UpgradeEffect): string[] {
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
  const { from, rate } = pack.economy.trust;
  const trustBonus = state.reputation >= from ? Math.max(0, Math.round(pay * rate)) : 0;
  return {
    day: state.day,
    failed: state.failed,
    correct: state.verdicts.filter((verdict) => verdict.correct).length,
    total: state.cases.length,
    earnings: state.failed ? 0 : Math.max(0, pay + bonus + trustBonus),
    speedBonus: state.failed ? 0 : bonus,
    trustBonus: state.failed ? 0 : trustBonus,
    reputationBefore: state.startReputation,
    reputationAfter: state.reputation,
    elapsedMs: sum((verdict) => verdict.elapsedMs),
    doubled: false,
    mistakes: noteMistakes(pack, state),
  };
}

/** Pays the shift out. A failed day pays nothing and is played again with different people. */
export function settleShift(pack: ContentPack, career: Career, state: ShiftState): Career {
  if (state.phase !== 'finished' || state.day !== career.day || state.attempt !== career.attempt) return career;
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
    totals: {
      correct: career.totals.correct + summary.correct,
      judged: career.totals.judged + state.verdicts.length,
      shifts: career.totals.shifts + 1,
    },
    lastSummary: summary,
  };
}

export function doubleEarnings(pack: ContentPack, career: Career): Career {
  const summary = career.lastSummary;
  if (!summary || !canDoubleEarnings(pack, summary)) return career;
  return { ...career, money: career.money + summary.earnings, lastSummary: { ...summary, doubled: true } };
}

import { activeRules, lastDay } from './days';
import { defaultDecision, findViolations } from './evaluate';
import { buildShiftCases } from './planner';
import { hashSeed } from './rng';
import type {
  Career,
  ContentPack,
  Evidence,
  Finding,
  GameCase,
  MistakeKind,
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

/** Combined effect of an upgrade: the highest owned level replaces the ones below. */
export function upgradeEffect(pack: ContentPack, career: Career, upgradeId: string): UpgradeEffect {
  const upgrade = pack.upgrades.find((entry) => entry.id === upgradeId);
  return upgrade?.levels[upgradeLevel(career, upgradeId) - 1]?.effect ?? {};
}

// ── Shift ───────────────────────────────────────────────────────────────────

export function shiftSeed(career: Career): number {
  return hashSeed(career.seed, career.day, career.attempt);
}

export function startShift(pack: ContentPack, career: Career): ShiftState {
  const seed = shiftSeed(career);
  const reputation = Math.max(career.reputation, pack.economy.minShiftReputation);
  return {
    day: career.day,
    attempt: career.attempt,
    seed,
    cases: buildShiftCases(pack, career.day, seed),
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
  const change = mistake ? pack.economy.wrong[mistake] : pack.economy.correct;
  return {
    caseId: person.id,
    storyId: person.storyId,
    decision,
    correctDecision,
    correct,
    mistake,
    money: change.money,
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
  const { hintsPerCase } = pack.economy.offers;
  return (
    offersEnabled(pack, state.day) &&
    state.phase === 'inspecting' &&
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

/** What a hint points at: the rule that settles the case, or `null` when nothing is wrong. */
export function hintRule(pack: ContentPack, person: GameCase): string | null {
  const decisive = person.truth.brokenRules.find(
    (ruleId) => pack.rules.find((rule) => rule.id === ruleId)?.decision === person.truth.decision,
  );
  return decisive ?? null;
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

export function summarize(state: ShiftState): ShiftSummary {
  const sum = (read: (verdict: Verdict) => number) => state.verdicts.reduce((total, entry) => total + read(entry), 0);
  const bonus = sum((verdict) => verdict.speedBonus);
  return {
    day: state.day,
    failed: state.failed,
    correct: state.verdicts.filter((verdict) => verdict.correct).length,
    total: state.cases.length,
    earnings: state.failed ? 0 : Math.max(0, sum((verdict) => verdict.money) + bonus),
    speedBonus: state.failed ? 0 : bonus,
    reputationBefore: state.startReputation,
    reputationAfter: state.reputation,
    elapsedMs: sum((verdict) => verdict.elapsedMs),
    doubled: false,
  };
}

/** Pays the shift out. A failed day pays nothing and is played again with different people. */
export function settleShift(pack: ContentPack, career: Career, state: ShiftState): Career {
  if (state.phase !== 'finished' || state.day !== career.day || state.attempt !== career.attempt) return career;
  const summary = summarize(state);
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

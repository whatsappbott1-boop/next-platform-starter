/**
 * The vocabulary of the decision-game engine.
 *
 * Nothing in here knows about airports. A game is a `ContentPack`: documents, items,
 * questions, rules and people described as plain data. The engine turns a pack and a
 * seed into solvable cases, judges decisions and runs the shift.
 */

export type Value = string | number | boolean | readonly string[];

// ── Reading evidence ────────────────────────────────────────────────────────

/** Points at one piece of information the player can see. */
export type Ref =
  | { readonly doc: string; readonly field: string }
  | { readonly answer: string }
  | { readonly world: string }
  | { readonly lookup: string; readonly key: Ref };

export type Operand =
  | Ref
  | { readonly value: Value }
  /** Number of things in the bag, counting every copy. */
  | { readonly pieces: true };

export interface ItemFilter {
  readonly tag?: string;
  readonly hidden?: boolean;
  /** Matches stacks of at least this many identical items. */
  readonly minQty?: number;
  /** Matches items that this list field of a document does not mention. */
  readonly notListedIn?: { readonly doc: string; readonly field: string };
}

export type Comparator = 'eq' | 'neq' | 'lt' | 'gt';

/** When a rule is broken, written as data. */
export type Condition =
  | { readonly all: readonly Condition[] }
  | { readonly any: readonly Condition[] }
  | { readonly not: Condition }
  | { readonly compare: readonly [Operand, Comparator, Operand] }
  | { readonly hasItem: ItemFilter }
  /** True when nothing with this tag is in the bag. */
  | { readonly lacksItem: string }
  /** True when another active rule carrying this tag is broken. */
  | { readonly ruleBroken: string };

export interface CaseItem {
  readonly itemId: string;
  readonly qty: number;
  readonly hidden: boolean;
}

/**
 * Everything the player can find out with starting equipment, and the only input of the
 * rule evaluator. Behaviour is deliberately absent: a rule cannot refer to nervousness.
 */
export interface Evidence {
  readonly world: Readonly<Record<string, Value>>;
  readonly documents: Readonly<Record<string, Readonly<Record<string, Value>>>>;
  readonly items: readonly CaseItem[];
  readonly answers: Readonly<Record<string, Value>>;
}

/** One piece of evidence that supports a finding. Shown when a decision is explained. */
export type Clue =
  | { readonly kind: 'field'; readonly doc: string; readonly field: string; readonly value: Value }
  | { readonly kind: 'answer'; readonly question: string; readonly value: Value }
  | { readonly kind: 'world'; readonly key: string; readonly value: Value }
  | { readonly kind: 'lookup'; readonly table: string; readonly key: Value; readonly value: Value }
  | { readonly kind: 'pieces'; readonly value: number }
  /** Something that had to be in the bag and was not. */
  | { readonly kind: 'absent'; readonly tag: string }
  | {
      readonly kind: 'item';
      readonly itemId: string;
      readonly qty: number;
      readonly hidden: boolean;
      readonly missingFrom?: { readonly doc: string; readonly field: string };
    };

export interface Finding {
  readonly ruleId: string;
  readonly decision: string;
  readonly clues: readonly Clue[];
}

// ── Building cases ──────────────────────────────────────────────────────────

export type ValueExpr =
  | { readonly value: Value }
  | { readonly var: string }
  | { readonly world: string }
  | { readonly field: { readonly doc: string; readonly field: string } }
  | { readonly pick: string }
  | { readonly pickOther: string; readonly than: ValueExpr }
  | { readonly int: readonly [number, number] }
  | { readonly sum: readonly ValueExpr[] }
  | { readonly join: readonly ValueExpr[] }
  | { readonly lookup: string; readonly key: ValueExpr }
  /** Number of things in the bag, counting every copy. */
  | { readonly pieces: true };

/** A change applied on top of a consistent, innocent case. */
export type Mutation =
  | { readonly setField: { readonly doc: string; readonly field: string }; readonly to: ValueExpr }
  | { readonly setAnswer: string; readonly to: ValueExpr; readonly line?: string }
  | { readonly setMood: number }
  | {
      readonly addItem: string;
      readonly qty?: readonly [number, number];
      readonly hidden?: boolean;
      /** List field that legitimately covers the item. The document is created if needed. */
      readonly coveredBy?: { readonly doc: string; readonly field: string };
    }
  /** Takes everything with this tag out of the bag. */
  | { readonly removeItem: string }
  /** Lists an item with this tag that is not in the bag, e.g. paperwork for the wrong thing. */
  | { readonly listItem: string; readonly in: { readonly doc: string; readonly field: string } };

export type FieldFormat = 'text' | 'date' | 'days' | 'key' | 'seal' | 'items' | 'pieces';

export interface DocumentDef {
  readonly id: string;
  readonly fields: readonly {
    readonly id: string;
    readonly format: FieldFormat;
    /** Names the values of a `key` field, e.g. `country`. Defaults to the field id. */
    readonly words?: string;
  }[];
}

export interface ItemDef {
  readonly id: string;
  readonly tags: readonly string[];
  readonly material: string;
  readonly value: number;
  /** What the owner may say when somebody looks at it. Small talk: it never says whether it is allowed. */
  readonly remarks: readonly string[];
}

export interface QuestionDef {
  readonly id: string;
  /**
   * Text ids of possible replies, by claimed value. `*` is used for any other value.
   * Every reply must make its claim recognisable.
   */
  readonly lines: Readonly<Record<string, readonly string[]>>;
  /** Name under which a reply receives the claimed value. Defaults to `claim`. */
  readonly param?: string;
  /** The same claim, put so that the listener has to work it out. */
  readonly roundabout?: RoundaboutDef;
}

/**
 * Says the day of the flight home instead of a number of days, or describes a country instead of
 * naming it. Only the words change: the claim stays, so the case stays as solvable as it was.
 */
export interface RoundaboutDef {
  readonly fromDay: number;
  readonly chance: number;
  /** Name under which a line receives `value`. It gets the plain claim as well. */
  readonly param: string;
  /** What is said instead of the claim. The claim is the variable `claim`. */
  readonly value: ValueExpr;
  /** `value` is a date and has to be in the same month as today, so that nobody needs a calendar. */
  readonly sameMonth?: boolean;
  readonly lines: readonly string[];
}

export interface DecisionDef {
  readonly id: string;
  /** When several rules are broken the most severe decision is the correct one. */
  readonly severity: number;
}

export interface RuleDef {
  readonly id: string;
  readonly decision: string;
  readonly tags: readonly string[];
  /** Part of the desk that holds the proof. Used by hints. */
  readonly station: string;
  /** How often the rule is broken compared with the others. Defaults to 1. */
  readonly weight?: number;
  readonly brokenWhen: Condition;
}

export interface ArchetypeDef {
  readonly id: string;
  readonly minDay: number;
  readonly purposes: readonly string[];
  readonly items: readonly string[];
  readonly greetings: readonly string[];
  /** Free-form hints for the artist, ignored by the engine. */
  readonly look: Readonly<Record<string, string>>;
}

export interface ScenarioDef {
  readonly id: string;
  readonly kind: 'violation' | 'decoy';
  /** Rule the scenario is about. A decoy looks like it breaks this rule, but does not. */
  readonly about: string | null;
  /** Rules this scenario breaks. Rules not yet active on the day are ignored. */
  readonly breaks: readonly string[];
  /** Rules that must be active. */
  readonly needs: readonly string[];
  /** Rules that must not be active yet. */
  readonly unless: readonly string[];
  /** Two scenarios of the same group are never combined. */
  readonly group: string;
  readonly minDay: number;
  readonly weight: number;
  readonly ops: readonly Mutation[];
  /** Only makes sense for two people traveling together. */
  readonly company?: boolean;
}

/** A second person at the desk. Laid over the innocent case before anything goes wrong. */
export interface CompanyDef {
  readonly fromDay: number;
  /** How often people travel together when their case does not need it. */
  readonly chance: number;
  readonly vars: readonly (readonly [string, ValueExpr])[];
  readonly nameVar: string;
  readonly documents: Readonly<Record<string, Readonly<Record<string, ValueExpr>>>>;
  readonly answers: Readonly<Record<string, ValueExpr>>;
}

export interface Companion {
  readonly name: string;
  readonly look: Readonly<Record<string, string>>;
  readonly lookSeed: number;
}

export interface StoryDef {
  readonly id: string;
  /** A second visit. The greeting depends on how the first one was judged. */
  readonly sequel?: { readonly of: string; readonly good: string; readonly bad: string };
  readonly companion?: Companion;
  readonly archetype: string;
  readonly name: string;
  readonly look: Readonly<Record<string, string>>;
  readonly mood: number;
  readonly greeting: string;
  readonly documents: Readonly<Record<string, Readonly<Record<string, ValueExpr>>>>;
  readonly items: readonly CaseItem[];
  readonly answers: Readonly<Record<string, { readonly claim: ValueExpr; readonly line: string }>>;
  readonly moodLine: string;
  readonly breaks: readonly string[];
}

export interface DayDef {
  readonly day: number;
  /** At most one new rule a day, by construction. */
  readonly newRule: string | null;
  readonly guilty: readonly [number, number];
  readonly itemCount: readonly [number, number];
  readonly comboChance: number;
  readonly fixed: readonly { readonly slot: number; readonly story: string }[];
}

/** A temporary order that changes one day after the written ones. */
export interface CircularDef {
  readonly id: string;
  /** Rules that do not count today. */
  readonly suspends?: readonly string[];
  /** A rule that is broken more often today. */
  readonly focus?: string;
  readonly guilty?: DayDef['guilty'];
  /** Multiplies the pay for a right decision. */
  readonly pay?: number;
}

/** Something that only looks nice. Never changes the game. */
export interface DecorationDef {
  readonly id: string;
  readonly cost: number;
}

export interface PaintDef {
  readonly id: string;
  readonly part: 'wall' | 'floor';
  readonly color: string;
  /** Free paint is there from the start. */
  readonly cost: number;
}

/**
 * Something that happens in the middle of a shift. What it hides is never held against anybody:
 * every rule that would need it is suspended for the people it touches.
 */
export interface EventDef {
  readonly id: string;
  /** How many people in a row it lasts. */
  readonly span: number;
  readonly fromDay: number;
  readonly suspends: readonly string[];
  readonly hides: { readonly bag?: boolean; readonly document?: string };
  /** Multiplies the speed bonus. */
  readonly speed?: number;
  /** Multiplies every change of reputation. */
  readonly stakes?: number;
}

/** The chief wants a certain decision. Sometimes that is even the right one. */
export interface OrderDef {
  readonly id: string;
  readonly day: number;
  readonly wants: string;
  /** Whether the wish happens to agree with the rules. */
  readonly right: boolean;
  /** The order is about this story person. Otherwise somebody suitable is found. */
  readonly story?: string;
}

/** "Are you sure?" A bet on one answer: liars slip, honest people take offense. */
export interface PressingDef {
  readonly fromDay: number;
  readonly caught: { readonly money: number; readonly reputation: number };
  readonly offended: { readonly money: number; readonly reputation: number };
  /** What a liar says, by question. */
  readonly slips: Readonly<Record<string, readonly string[]>>;
  readonly honest: readonly string[];
}

export interface DifficultyDef {
  readonly id: string;
  /** Multiplies what a wrong decision costs. */
  readonly penalty: number;
  /** Multiplies the pay for a right decision. */
  readonly pay: number;
  /** Multiplies the time in which the speed bonus runs out. */
  readonly time: number;
  readonly hintsPerShift: number;
}

/** One shift a day that is the same for everybody. */
export interface DailyDef extends Pick<DayDef, 'guilty' | 'itemCount' | 'comboChance'> {
  /** The rules of this day apply. Opens when the career reaches it, so nobody meets a new rule here. */
  readonly day: number;
  readonly pay: number;
}

/** Something to do this week. Missing it costs nothing. */
export interface GoalDef {
  readonly id: string;
  readonly counter: string;
  readonly target: number;
  readonly fromDay: number;
}

export interface AchievementDef {
  readonly id: string;
  readonly counter: string;
  readonly target: number;
}

/**
 * Body language while answering. More likely with a lie, but honest people do it as well:
 * a tell says where to look, never what is true. It is not part of the evidence.
 */
export interface TellsDef {
  readonly firstDay: number;
  readonly lying: number;
  readonly honest: number;
  /** When the answer to a question is a lie. */
  readonly lies: Readonly<Record<string, Condition>>;
  /** One shared pool, so the words never give the truth away. */
  readonly lines: readonly string[];
}

export interface UpgradeDef {
  readonly id: string;
  readonly levels: readonly { readonly cost: number; readonly effect: UpgradeEffect }[];
}

export interface UpgradeEffect {
  readonly flags?: readonly string[];
  /** Rules this level checks automatically. */
  readonly checks?: readonly string[];
  readonly charges?: number;
  /** Item tags this level reacts to. */
  readonly detects?: readonly string[];
}

export interface EconomyDef {
  readonly casesPerShift: number;
  readonly startMoney: number;
  readonly startReputation: number;
  readonly maxReputation: number;
  /** Every shift begins with at least this much reputation. */
  readonly minShiftReputation: number;
  readonly correct: { readonly money: number; readonly reputation: number };
  /** From this day on a right decision is expected and earns less reputation. */
  readonly veteran: { readonly fromDay: number; readonly reputation: number };
  /** Extra share of the pay for ending a shift with at least this much reputation. */
  readonly trust: { readonly from: number; readonly rate: number };
  readonly wrong: {
    /** An innocent person was punished. */
    readonly accusedInnocent: { readonly money: number; readonly reputation: number };
    /** A guilty person was let through. */
    readonly missed: { readonly money: number; readonly reputation: number };
    /** Guilty, but the sanction was wrong. */
    readonly wrongSanction: { readonly money: number; readonly reputation: number };
  };
  readonly speed: { readonly bonus: number; readonly fullUntilMs: number; readonly zeroAtMs: number };
  /** Right decisions in a row pay more and more, across shifts, up to a limit. */
  readonly streak: { readonly from: number; readonly step: number; readonly max: number };
  readonly offers: {
    readonly firstDay: number;
    readonly secondChancesPerShift: number;
    readonly hintsPerCase: number;
  };
}

export interface MoodDef {
  /** Weights for mood level 0, 1, 2, 3. */
  readonly innocent: readonly number[];
  readonly guilty: readonly number[];
  readonly question: string;
  readonly calmLines: readonly string[];
  /** One shared pool: a reason never gives guilt away. */
  readonly nervousLines: readonly string[];
}

/** What people say once they know what happens to them. Lines about feelings, never about the evidence. */
export interface ReactionsDef {
  /** The right decision, by decision. */
  readonly right: Readonly<Record<string, readonly string[]>>;
  /** Innocent and punished. */
  readonly wronged: readonly string[];
  /** Guilty and let through. */
  readonly slipped: readonly string[];
  /** Guilty, but got away with less than they should have. */
  readonly lenient: readonly string[];
  /** Guilty, but of something smaller. */
  readonly harsh: readonly string[];
}

/** Small talk about the bag that has nothing to do with a single thing in it. */
export interface RemarksDef {
  /** So many of the same that the owner has to say something. */
  readonly many: { readonly from: number; readonly lines: readonly string[] };
  readonly hidden: readonly string[];
}

export interface GuideStep {
  readonly id: string;
  readonly caseIndex: number;
  /** UI target to highlight. */
  readonly target: string;
  /** Event that completes the step, e.g. `tab:bag`, `ask:contents`, `decide`. */
  readonly until: string;
}

export interface ContentPack {
  readonly id: string;
  /** Raise when a change would alter shifts that are already in progress. */
  readonly version: number;
  readonly decisions: readonly DecisionDef[];
  readonly documents: readonly DocumentDef[];
  readonly items: readonly ItemDef[];
  readonly questions: readonly QuestionDef[];
  readonly rules: readonly RuleDef[];
  readonly archetypes: readonly ArchetypeDef[];
  readonly scenarios: readonly ScenarioDef[];
  readonly stories: readonly StoryDef[];
  readonly days: readonly DayDef[];
  /** Template for every day after the last one. */
  readonly afterLastDay: Omit<DayDef, 'day' | 'newRule' | 'fixed'>;
  /** Orders for the days after the last one. Each is used once before any returns. */
  readonly circulars: readonly CircularDef[];
  /** Story people who come back after the last written day. */
  readonly visits: readonly { readonly day: number; readonly slot: number; readonly story: string }[];
  readonly decorations: readonly DecorationDef[];
  readonly upgrades: readonly UpgradeDef[];
  readonly economy: EconomyDef;
  readonly mood: MoodDef;
  readonly tells: TellsDef;
  readonly guide: readonly GuideStep[];
  readonly company: CompanyDef | null;
  readonly pressing: PressingDef;
  readonly reactions: ReactionsDef;
  readonly remarks: RemarksDef;
  readonly events: { readonly chance: number; readonly list: readonly EventDef[] };
  readonly orders: {
    readonly list: readonly OrderDef[];
    /** For doing what the chief wants against the rules. */
    readonly obeyed: { readonly money: number; readonly reputation: number };
    /** On top of the usual pay for sticking to the rules. */
    readonly refused: { readonly money: number; readonly reputation: number };
  };
  readonly difficulties: readonly DifficultyDef[];
  readonly daily: DailyDef;
  readonly paints: readonly PaintDef[];
  /** A day after the last written one that is no ordinary overtime: no order, all the old friends. */
  readonly finale: { readonly day: number; readonly guilty: DayDef['guilty'] } | null;
  /** Short news before the shift, by day. */
  readonly news: readonly { readonly day: number; readonly id: string }[];
  readonly pools: Readonly<Record<string, readonly string[]>>;
  readonly tables: Readonly<Record<string, Readonly<Record<string, Value>>>>;
  /** Values that are the same for everybody on a given day. */
  readonly world: Readonly<Record<string, { readonly base: number; readonly perDay: number }>>;
  /** Recipe for a consistent, innocent case. */
  readonly baseline: {
    readonly vars: readonly (readonly [string, ValueExpr])[];
    readonly nameVar: string;
    readonly documents: Readonly<Record<string, Readonly<Record<string, ValueExpr>>>>;
    readonly answers: Readonly<Record<string, ValueExpr>>;
    /** Tags of which everybody packs one thing. */
    readonly packs?: readonly string[];
    /** Fields that depend on the finished bag. */
    readonly afterPacking?: Readonly<Record<string, Readonly<Record<string, ValueExpr>>>>;
    /** Tag that is legal on every day. Archetype items must carry it. */
    readonly safeTag: string;
  };
  /** Whether the person was lying, independent of which rule they broke. */
  readonly deception: Condition;
}

// ── Cases and shifts ────────────────────────────────────────────────────────

export interface Line {
  readonly text: string;
  readonly params: Readonly<Record<string, string | number>>;
}

export interface GameCase {
  readonly id: string;
  readonly day: number;
  /** The rules that count for this person. */
  readonly rules: readonly string[];
  readonly event: string | null;
  readonly order: { readonly id: string; readonly wants: string; readonly right: boolean } | null;
  readonly companion: Companion | null;
  readonly archetypeId: string;
  readonly storyId: string | null;
  readonly name: string;
  readonly look: Readonly<Record<string, string>>;
  readonly lookSeed: number;
  readonly mood: number;
  readonly greeting: Line;
  readonly answers: Readonly<Record<string, Line>>;
  /** Text id of what the person did while answering, by question. A reason to look, not evidence. */
  readonly tells: Readonly<Record<string, string>>;
  readonly evidence: Evidence;
  /** What the author of the case intended. Never shown to the evaluator. */
  readonly truth: {
    readonly scenarios: readonly string[];
    readonly brokenRules: readonly string[];
    readonly decision: string;
  };
}

export type MistakeKind = 'accusedInnocent' | 'missed' | 'wrongSanction';

export interface Verdict {
  readonly caseId: string;
  readonly storyId: string | null;
  readonly decision: string;
  readonly correctDecision: string;
  readonly correct: boolean;
  readonly mistake: MistakeKind | null;
  readonly money: number;
  readonly speedBonus: number;
  readonly reputation: number;
  readonly elapsedMs: number;
  /** Right decisions in a row, this one included. */
  readonly streak: number;
  readonly streakBonus: number;
  /** What the player made of an order that was against the rules. */
  readonly order: 'obeyed' | 'refused' | null;
}

/** One "are you sure?" and what came of it. */
export interface Press {
  readonly index: number;
  readonly question: string;
  readonly caught: boolean;
  readonly money: number;
  readonly reputation: number;
}

export type ShiftMode = 'career' | 'daily';

/** What a shift remembers of the career so far. Changes only words, never who is guilty. */
export interface ShiftContext {
  readonly deckSeed: number;
  /** Number of shifts played before this one. */
  readonly turn: number;
  /** How earlier story people were judged. */
  readonly past: Readonly<Record<string, boolean>>;
}

/** With the same recipe the same people come again. */
export interface ShiftRecipe {
  readonly mode: ShiftMode;
  readonly day: number;
  readonly seed: number;
  readonly context: ShiftContext;
}

export type ShiftPhase = 'inspecting' | 'verdict' | 'finished';

export interface ShiftState extends ShiftRecipe {
  /** The content pack it was made from. */
  readonly packId: string;
  /** Calendar day of a daily shift. */
  readonly date: string | null;
  readonly difficulty: string;
  readonly attempt: number;
  readonly cases: readonly GameCase[];
  readonly index: number;
  readonly phase: ShiftPhase;
  readonly startReputation: number;
  /** Right decisions in a row before this shift. */
  readonly startStreak: number;
  readonly reputation: number;
  readonly verdicts: readonly Verdict[];
  readonly presses: readonly Press[];
  readonly secondChancesUsed: number;
  /** Case being judged again after a second chance. */
  readonly retriedCase: number | null;
  readonly hintedCases: readonly number[];
  readonly chargesUsed: number;
  readonly chargedCases: readonly number[];
  readonly failed: boolean;
}

export type ShiftAction =
  | {
      readonly type: 'decide';
      readonly decision: string;
      readonly elapsedMs: number;
      /** `false` when the player has switched the timer off: no speed bonus. */
      readonly timed?: boolean;
    }
  | { readonly type: 'secondChance' }
  | { readonly type: 'hint' }
  | { readonly type: 'press'; readonly question: string }
  | { readonly type: 'charge' }
  | { readonly type: 'next' };

/** One wrong decision, kept so that the player can learn from it after the shift. */
export interface MistakeNote {
  /** Place in the shift. */
  readonly index: number;
  readonly name: string;
  readonly archetypeId: string;
  readonly storyId: string | null;
  readonly lookSeed: number;
  readonly kind: MistakeKind;
  readonly decision: string;
  readonly correctDecision: string;
  /** The rule that settled the case. `null` when nothing was wrong. */
  readonly ruleId: string | null;
}

export interface ShiftSummary {
  readonly day: number;
  readonly failed: boolean;
  readonly correct: number;
  readonly total: number;
  readonly earnings: number;
  readonly speedBonus: number;
  readonly trustBonus: number;
  readonly streakBonus: number;
  /** Right decisions in a row at the end, counting the shifts before. */
  readonly streak: number;
  readonly reputationBefore: number;
  readonly reputationAfter: number;
  readonly elapsedMs: number;
  readonly doubled: boolean;
  /** Earned or lost by asking "are you sure?". */
  readonly pressing: number;
  readonly mistakes: readonly MistakeNote[];
  /** Which decisions were right, in order. */
  readonly marks: readonly boolean[];
  /** To open a case again. `null` in summaries from before this existed. */
  readonly recipe: ShiftRecipe | null;
}

export interface Career {
  readonly seed: number;
  /** Next day to play. */
  readonly day: number;
  readonly attempt: number;
  readonly money: number;
  readonly reputation: number;
  readonly upgrades: Readonly<Record<string, number>>;
  readonly decorations: readonly string[];
  readonly paints: readonly string[];
  readonly wall: string;
  readonly floor: string;
  /** Orders against the rules, by what the player made of them. */
  readonly orders: Readonly<Record<string, 'obeyed' | 'refused'>>;
  /** Whether each story person was judged correctly. */
  readonly stories: Readonly<Record<string, boolean>>;
  readonly guideDone: boolean;
  readonly totals: { readonly correct: number; readonly judged: number; readonly shifts: number };
  /** Right decisions in a row, up to now. */
  readonly streak: number;
  readonly lastSummary: ShiftSummary | null;
}

// ── Everything that outlives a career ───────────────────────────────────────

/** Things worth telling after a shift. */
export interface News {
  readonly items: readonly string[];
  readonly archetypes: readonly string[];
  readonly achievements: readonly string[];
  /** The goal of the week was reached with this shift. */
  readonly goal: { readonly id: string; readonly trophy: string | null; readonly money: number } | null;
}

export interface DailyResult {
  /** Calendar day, e.g. `2026-12-29`. */
  readonly date: string;
  readonly summary: ShiftSummary;
}

export interface Profile {
  readonly counters: Readonly<Record<string, number>>;
  /** Everybody and everything the player has met. */
  readonly album: {
    readonly archetypes: readonly string[];
    readonly items: readonly string[];
    readonly stories: readonly string[];
  };
  readonly trophies: readonly string[];
  readonly week: { readonly key: string; readonly goal: string; readonly from: number; readonly done: boolean } | null;
  readonly daily: DailyResult | null;
  readonly news: News | null;
}

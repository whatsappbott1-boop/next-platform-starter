import { createRng, hashSeed } from './rng';
import type { AchievementDef, Career, ContentPack, GoalDef, News, Profile, ShiftState } from './types';

/** Counters, album, weekly goal and achievements: what stays when a career starts over. */
export function newProfile(): Profile {
  return {
    counters: {},
    album: { archetypes: [], items: [], stories: [] },
    trophies: [],
    week: null,
    daily: null,
    news: null,
  };
}

/** Player time, passed in so that the engine never looks at a clock. */
export interface Today {
  /** Calendar day, e.g. `2026-12-29`. */
  readonly date: string;
  /** Calendar week, e.g. `2026-W53`. */
  readonly week: string;
}

/** What a player has to know about goals and achievements. They span all packs of a game. */
export interface Ambitions {
  readonly goals: readonly GoalDef[];
  readonly achievements: readonly AchievementDef[];
  /** Rewards for weekly goals, in the order in which they are handed out. */
  readonly trophies: readonly string[];
  /** Paid once all trophies have been won. */
  readonly goalPay: number;
}

const union = (known: readonly string[], found: readonly string[]) => [...new Set([...known, ...found])];
const fresh = (known: readonly string[], found: readonly string[]) => [...new Set(found)].filter((id) => !known.includes(id));

/** What one shift adds to the counters. Goals and achievements refer to these names. */
function countShift(pack: ContentPack, shift: ShiftState): Record<string, number> {
  const judged = shift.verdicts.flatMap((verdict, index) => {
    const person = shift.cases[index];
    return person ? [{ verdict, person }] : [];
  });
  const count = (test: (entry: (typeof judged)[number]) => boolean) => judged.filter(test).length;
  const strictest = pack.decisions.reduce((a, b) => (b.severity > a.severity ? b : a)).id;
  const right = count(({ verdict }) => verdict.correct);
  const perfect = Number(!shift.failed && right === shift.cases.length);
  return {
    shifts: 1,
    correct: right,
    perfect,
    lies: shift.presses.filter(({ caught }) => caught).length,
    arrests: count(({ verdict }) => verdict.correct && verdict.decision === strictest),
    nervous: count(({ verdict, person }) => verdict.correct && person.mood === 3 && person.truth.brokenRules.length === 0),
    pairs: count(({ verdict, person }) => verdict.correct && person.companion !== null),
    refused: count(({ verdict }) => verdict.order === 'refused'),
    dailies: Number(shift.mode === 'daily'),
    perfectDailies: shift.mode === 'daily' ? perfect : 0,
  };
}

/** The goal of the week. The same for everybody who has come equally far. */
export function goalOf({ goals }: Ambitions, week: string, day: number) {
  const open = goals.filter(({ fromDay }) => fromDay <= day);
  return open.length > 0 ? createRng(hashSeed('week', week)).pick(open) : null;
}

/** Starts a new week. An unfinished goal simply goes away. */
export function turnWeek(profile: Profile, ambitions: Ambitions, { week }: Today, day: number): Profile {
  if (profile.week?.key === week) return profile;
  const goal = goalOf(ambitions, week, day);
  if (!goal) return profile.week === null ? profile : { ...profile, week: null };
  return { ...profile, week: { key: week, goal: goal.id, from: profile.counters[goal.counter] ?? 0, done: false } };
}

export function goalProgress(profile: Profile, { goals }: Ambitions) {
  const goal = goals.find(({ id }) => id === profile.week?.goal);
  if (!goal || !profile.week) return null;
  const value = Math.min(goal.target, (profile.counters[goal.counter] ?? 0) - profile.week.from);
  return { goal, value, done: profile.week.done };
}

/** Counters that are kept elsewhere join in under their own names. */
export function countersOf(profile: Profile, careers: readonly Career[]): Readonly<Record<string, number>> {
  return {
    ...profile.counters,
    types: profile.album.archetypes.length,
    items: profile.album.items.length,
    stories: profile.album.stories.length,
    decorations: Math.max(0, ...careers.map(({ decorations }) => decorations.length)),
    days: careers.reduce((sum, { day }) => sum + day - 1, 0),
  };
}

export function achieved({ achievements }: Ambitions, counters: Readonly<Record<string, number>>): string[] {
  return achievements.filter(({ counter, target }) => (counters[counter] ?? 0) >= target).map(({ id }) => id);
}

/** Books a finished shift and says what was new in it. `careers` are the ones after the shift. */
export function recordShift(
  pack: ContentPack,
  ambitions: Ambitions,
  before: Profile,
  shift: ShiftState,
  careers: { readonly before: readonly Career[]; readonly after: readonly Career[] },
  today: Today,
): { readonly profile: Profile; readonly money: number } {
  const start = turnWeek(before, ambitions, today, Math.max(...careers.before.map(({ day }) => day)));
  const met = shift.cases.slice(0, shift.verdicts.length);
  const items = met.flatMap(({ evidence }) => evidence.items.map(({ itemId }) => itemId));
  const strangers = met.filter(({ storyId }) => storyId === null).map(({ archetypeId }) => archetypeId);
  // A second visit is the same person.
  const stories = met.flatMap(({ storyId }) =>
    storyId === null ? [] : [pack.stories.find(({ id }) => id === storyId)?.sequel?.of ?? storyId],
  );
  const added = countShift(pack, shift);
  const counters = { ...start.counters };
  for (const [name, amount] of Object.entries(added)) counters[name] = (counters[name] ?? 0) + amount;
  // A record, not a sum.
  if (shift.mode === 'career') counters['streak'] = Math.max(counters['streak'] ?? 0, ...shift.verdicts.map(({ streak }) => streak));

  let profile: Profile = {
    ...start,
    counters,
    album: {
      archetypes: union(start.album.archetypes, strangers),
      items: union(start.album.items, items),
      stories: union(start.album.stories, stories),
    },
  };

  let goal: News['goal'] = null;
  const progress = goalProgress(profile, ambitions);
  if (progress && !progress.done && progress.value >= progress.goal.target && profile.week) {
    const trophy = ambitions.trophies.find((id) => !profile.trophies.includes(id)) ?? null;
    goal = { id: progress.goal.id, trophy, money: trophy === null ? ambitions.goalPay : 0 };
    profile = {
      ...profile,
      week: { ...profile.week, done: true },
      trophies: trophy === null ? profile.trophies : [...profile.trophies, trophy],
    };
  }

  const already = achieved(ambitions, countersOf(before, careers.before));
  const news: News = {
    items: fresh(before.album.items, items),
    archetypes: fresh(before.album.archetypes, strangers),
    achievements: achieved(ambitions, countersOf(profile, careers.after)).filter((id) => !already.includes(id)),
    goal,
  };
  return { profile: { ...profile, news }, money: goal?.money ?? 0 };
}

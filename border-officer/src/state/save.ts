import { airportOf, airports, HOME } from '@/content/airports';
import {
  casesOf,
  dailyRecipe,
  difficultyOf,
  newCareer,
  newProfile,
  shiftContext,
  shiftSeed,
  type Career,
  type ContentPack,
  type DailyResult,
  type MistakeNote,
  type Press,
  type Profile,
  type ShiftRecipe,
  type ShiftState,
  type ShiftSummary,
  type Verdict,
} from '@/engine';
import { isLanguage, type Language } from '@/i18n/languages';
import type { AgeGroup } from '@/services/age';

export interface Settings {
  /** `null` follows the device. */
  readonly language: Language | null;
  readonly haptics: boolean;
  readonly timer: boolean;
  readonly sound: boolean;
  readonly voices: boolean;
  readonly music: boolean;
  /** Counts from the next shift on. */
  readonly difficulty: string;
}

export interface SaveData {
  /** Where the player works at the moment. */
  readonly airport: string;
  /** The career at this airport. */
  readonly career: Career;
  /** Careers at the other airports. */
  readonly careers: Readonly<Record<string, Career>>;
  readonly shift: ShiftState | null;
  /** The career shift that waits while the daily one is played. */
  readonly parked: ShiftState | null;
  /** Finished tutorial steps of the running shift. */
  readonly guide: readonly string[];
  readonly settings: Settings;
  /** Answer of the age screen, without the birth year. `null` until it has been asked. */
  readonly ageGroup: AgeGroup | null;
  readonly profile: Profile;
}

export function newSave(seed: number): SaveData {
  const pack = airportOf(HOME);
  return {
    airport: HOME,
    career: newCareer(pack, seed),
    careers: {},
    shift: null,
    parked: null,
    guide: [],
    settings: DEFAULT_SETTINGS,
    ageGroup: null,
    profile: newProfile(),
  };
}

export const DEFAULT_SETTINGS: Settings = {
  language: null,
  haptics: true,
  timer: true,
  sound: true,
  voices: true,
  music: true,
  difficulty: 'normal',
};

const SCHEMA = 1;

type Json = Record<string, unknown>;
const isRecord = (value: unknown): value is Json => typeof value === 'object' && value !== null && !Array.isArray(value);
const isCount = (value: unknown): value is number => Number.isInteger(value) && (value as number) >= 0;
const isStrings = (value: unknown): value is string[] => Array.isArray(value) && value.every((entry) => typeof entry === 'string');
const isCounts = (value: unknown): value is number[] => Array.isArray(value) && value.every(isCount);
/** Keeps the entries that pass the test and forgets the rest. */
const pickEntries = <T>(value: unknown, test: (entry: unknown) => entry is T): Record<string, T> =>
  isRecord(value) ? Object.fromEntries(Object.entries(value).filter((entry): entry is [string, T] => test(entry[1]))) : {};
const isBoolean = (value: unknown): value is boolean => typeof value === 'boolean';
const isOrder = (value: unknown): value is 'obeyed' | 'refused' => value === 'obeyed' || value === 'refused';

/** People are left out: they are rebuilt from the seed, which keeps the save small and valid. */
const withoutCases = (shift: ShiftState | null) => (shift ? { ...shift, cases: undefined } : null);

export function serializeSave(data: SaveData): string {
  return JSON.stringify({
    schema: SCHEMA,
    versions: Object.fromEntries(airports.map(({ id, version }) => [id, version])),
    ...data,
    shift: withoutCases(data.shift),
    parked: withoutCases(data.parked),
  });
}

function readRecipe(value: unknown): ShiftRecipe | null {
  if (!isRecord(value) || !isCount(value['day']) || !isCount(value['seed']) || !isRecord(value['context'])) return null;
  const { mode, day, seed, context } = value;
  if ((mode !== 'career' && mode !== 'daily') || !isCount(context['deckSeed']) || !isCount(context['turn'])) return null;
  return { mode, day, seed, context: { deckSeed: context['deckSeed'], turn: context['turn'], past: pickEntries(context['past'], isBoolean) } };
}

/** `current` says whether the people in it can still be found: older content would build others. */
function readSummary(value: unknown, current: boolean): ShiftSummary | null {
  if (!isRecord(value)) return null;
  const numbers = ['day', 'correct', 'total', 'earnings', 'speedBonus', 'reputationBefore', 'reputationAfter', 'elapsedMs'];
  if (!numbers.every((key) => Number.isFinite(value[key]))) return null;
  if (typeof value['failed'] !== 'boolean' || typeof value['doubled'] !== 'boolean') return null;
  // Older saves know less about a shift.
  const notes = Array.isArray(value['mistakes']) ? value['mistakes'] : [];
  const number = (key: string) => (Number.isFinite(value[key]) ? Number(value[key]) : 0);
  const { marks } = value;
  return {
    ...(value as unknown as ShiftSummary),
    trustBonus: number('trustBonus'),
    streakBonus: number('streakBonus'),
    streak: number('streak'),
    pressing: number('pressing'),
    mistakes: notes.filter(isMistake),
    marks: Array.isArray(marks) && marks.every(isBoolean) ? marks : [],
    recipe: current ? readRecipe(value['recipe']) : null,
  };
}

function isMistake(value: unknown): value is MistakeNote {
  return (
    isRecord(value) &&
    ['name', 'archetypeId', 'kind', 'decision', 'correctDecision'].every((key) => typeof value[key] === 'string') &&
    ['storyId', 'ruleId'].every((key) => value[key] === null || typeof value[key] === 'string') &&
    isCount(value['lookSeed'])
  );
}

function readCareer(pack: ContentPack, value: unknown, current: boolean): Career | null {
  if (!isRecord(value)) return null;
  const { seed, day, attempt, money, reputation, upgrades, decorations, paints, wall, floor, guideDone, totals } = value;
  if (!isCount(seed) || !isCount(day) || day < 1 || !isCount(attempt) || !isCount(money) || !isCount(reputation)) return null;
  const fresh = newCareer(pack, seed);
  const owned = pack.paints.filter(({ id, cost }) => cost === 0 || (isStrings(paints) && paints.includes(id)));
  const color = (part: 'wall' | 'floor', id: unknown) => owned.find((paint) => paint.part === part && paint.id === id)?.id ?? fresh[part];
  return {
    seed,
    day,
    attempt,
    money,
    reputation: Math.min(reputation, pack.economy.maxReputation),
    upgrades: isRecord(upgrades)
      ? Object.fromEntries(
          pack.upgrades.flatMap(({ id, levels }) => {
            const level = upgrades[id];
            return isCount(level) && level > 0 ? [[id, Math.min(level, levels.length)]] : [];
          }),
        )
      : fresh.upgrades,
    decorations: isStrings(decorations) ? pack.decorations.flatMap(({ id }) => (decorations.includes(id) ? [id] : [])) : [],
    paints: owned.flatMap(({ id, cost }) => (cost > 0 ? [id] : [])),
    wall: color('wall', wall),
    floor: color('floor', floor),
    orders: pickEntries(value['orders'], isOrder),
    stories: pickEntries(value['stories'], isBoolean),
    guideDone: guideDone === true,
    totals:
      isRecord(totals) && isCount(totals['correct']) && isCount(totals['judged']) && isCount(totals['shifts'])
        ? { correct: totals['correct'], judged: totals['judged'], shifts: totals['shifts'] }
        : fresh.totals,
    streak: isCount(value['streak']) ? value['streak'] : 0,
    lastSummary: readSummary(value['lastSummary'], current),
  };
}

function readVerdicts(pack: ContentPack, value: unknown, startStreak: number): Verdict[] | null {
  if (!Array.isArray(value)) return null;
  const decisions = pack.decisions.map((entry) => entry.id);
  const valid = value.every(
    (entry: unknown) =>
      isRecord(entry) &&
      decisions.includes(entry['decision'] as string) &&
      typeof entry['correct'] === 'boolean' &&
      ['money', 'speedBonus', 'reputation', 'elapsedMs'].every((key) => Number.isFinite(entry[key])),
  );
  if (!valid) return null;
  // Shifts from before streaks were counted: they count from here on, without back pay.
  let streak = startStreak;
  return (value as Verdict[]).map((entry) => {
    streak = entry.correct ? streak + 1 : 0;
    return { ...entry, streak, streakBonus: isCount(entry.streakBonus) ? entry.streakBonus : 0 };
  });
}

function isPress(value: unknown): value is Press {
  return (
    isRecord(value) &&
    isCount(value['index']) &&
    typeof value['question'] === 'string' &&
    typeof value['caught'] === 'boolean' &&
    Number.isFinite(value['money']) &&
    Number.isFinite(value['reputation'])
  );
}

function readShift(value: unknown, versions: unknown, careerAt: (airport: string) => Career | null): ShiftState | null {
  if (!isRecord(value) || typeof value['packId'] !== 'string') return null;
  const pack = airportOf(value['packId']);
  // A shift that was started with older content could contain different people. Start the day again.
  if (pack.id !== value['packId'] || !isRecord(versions) || versions[pack.id] !== pack.version) return null;
  const { mode, day, attempt, date, difficulty, index, phase, startReputation, reputation, secondChancesUsed, retriedCase } = value;
  const startStreak = isCount(value['startStreak']) ? value['startStreak'] : 0;
  const verdicts = readVerdicts(pack, value['verdicts'], startStreak);
  if (!isCount(attempt) || !isCount(index) || !verdicts) return null;
  if (phase !== 'inspecting' && phase !== 'verdict') return null;
  if (!isCount(startReputation) || !isCount(reputation) || !isCount(secondChancesUsed)) return null;
  if (verdicts.length !== index + (phase === 'verdict' ? 1 : 0)) return null;

  const daily = mode === 'daily' && typeof date === 'string';
  const career = daily ? null : careerAt(pack.id);
  if (!daily && (!career || day !== career.day || attempt !== career.attempt)) return null;
  const recipe: ShiftRecipe =
    daily || !career
      ? dailyRecipe(pack, String(date))
      : { mode: 'career', day: career.day, seed: shiftSeed(career), context: shiftContext(career) };
  const cases = casesOf(pack, recipe);
  if (index >= cases.length) return null;
  const { hintedCases, chargesUsed, chargedCases, presses } = value;
  return {
    ...recipe,
    packId: pack.id,
    date: daily ? date : null,
    difficulty: difficultyOf(pack, String(difficulty)).id,
    attempt,
    cases,
    index,
    phase,
    startReputation,
    startStreak,
    reputation,
    verdicts,
    presses: Array.isArray(presses) ? presses.filter(isPress) : [],
    secondChancesUsed,
    retriedCase: isCount(retriedCase) ? retriedCase : null,
    hintedCases: isCounts(hintedCases) ? hintedCases : [],
    chargesUsed: isCount(chargesUsed) ? chargesUsed : 0,
    chargedCases: isCounts(chargedCases) ? chargedCases : [],
    failed: false,
  };
}

function readDaily(value: unknown, current: boolean): DailyResult | null {
  if (!isRecord(value) || typeof value['date'] !== 'string') return null;
  const summary = readSummary(value['summary'], current);
  return summary ? { date: value['date'], summary } : null;
}

function readProfile(value: unknown, current: boolean): Profile {
  if (!isRecord(value)) return newProfile();
  const { album, trophies, week, daily } = value;
  const list = (key: string) => (isRecord(album) && isStrings(album[key]) ? album[key] : []);
  return {
    counters: pickEntries(value['counters'], isCount),
    album: { archetypes: list('archetypes'), items: list('items'), stories: list('stories') },
    trophies: isStrings(trophies) ? trophies : [],
    week:
      isRecord(week) && typeof week['key'] === 'string' && typeof week['goal'] === 'string' && isCount(week['from'])
        ? { key: week['key'], goal: week['goal'], from: week['from'], done: week['done'] === true }
        : null,
    daily: readDaily(daily, current),
    // Only interesting right after a shift.
    news: null,
  };
}

/** Reads a save defensively. `null` means that it cannot be used at all. */
export function parseSave(raw: string): SaveData | null {
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!isRecord(value) || value['schema'] !== SCHEMA) return null;
  const { versions, ageGroup } = value;
  const isCurrent = (id: string) => isRecord(versions) && versions[id] === airportOf(id).version;
  // Saves from before there was a second airport do not name the first.
  const airport = airports.find(({ id }) => id === value['airport'])?.id ?? HOME;
  const career = readCareer(airportOf(airport), value['career'], isCurrent(airport));
  if (!career) return null;
  const others = isRecord(value['careers']) ? value['careers'] : {};
  const careers = Object.fromEntries(
    airports.flatMap((pack) => {
      const read = pack.id === airport ? null : readCareer(pack, others[pack.id], isCurrent(pack.id));
      return read ? [[pack.id, read]] : [];
    }),
  );

  const settings = isRecord(value['settings']) ? value['settings'] : {};
  const flag = (key: 'haptics' | 'timer' | 'sound' | 'music') => {
    const chosen = settings[key];
    return typeof chosen === 'boolean' ? chosen : DEFAULT_SETTINGS[key];
  };
  const { language, difficulty } = settings;
  const careerAt = (id: string) => (id === airport ? career : (careers[id] ?? null));
  const shift = readShift(value['shift'], versions, careerAt);
  return {
    airport,
    career,
    careers,
    shift,
    parked: readShift(value['parked'], versions, careerAt),
    guide: shift && isStrings(value['guide']) ? value['guide'] : [],
    settings: {
      language: isLanguage(language) ? language : null,
      haptics: flag('haptics'),
      timer: flag('timer'),
      sound: flag('sound'),
      // Who asked for silence before travelers had voices still means it.
      voices: typeof settings['voices'] === 'boolean' ? settings['voices'] : flag('sound'),
      music: flag('music'),
      difficulty: airportOf(HOME).difficulties.find(({ id }) => id === difficulty)?.id ?? DEFAULT_SETTINGS.difficulty,
    },
    ageGroup: ageGroup === 'child' || ageGroup === 'adult' ? ageGroup : null,
    profile: readProfile(value['profile'], isCurrent(HOME)),
  };
}

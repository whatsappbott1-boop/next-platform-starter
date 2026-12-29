import {
  buildShiftCases,
  newCareer,
  shiftContext,
  type Career,
  type ContentPack,
  type MistakeNote,
  type ShiftState,
  type ShiftSummary,
  type Verdict,
} from '@/engine';
import type { Language } from '@/i18n';
import type { AgeGroup } from '@/services/age';

export interface Settings {
  /** `null` follows the device. */
  readonly language: Language | null;
  readonly haptics: boolean;
  readonly timer: boolean;
  readonly sound: boolean;
  readonly music: boolean;
}

export interface SaveData {
  readonly career: Career;
  readonly shift: ShiftState | null;
  /** Finished tutorial steps of the running shift. */
  readonly guide: readonly string[];
  readonly settings: Settings;
  /** Answer of the age screen, without the birth year. `null` until it has been asked. */
  readonly ageGroup: AgeGroup | null;
}

export const DEFAULT_SETTINGS: Settings = { language: null, haptics: true, timer: true, sound: true, music: true };

const SCHEMA = 1;

type Json = Record<string, unknown>;
const isRecord = (value: unknown): value is Json => typeof value === 'object' && value !== null && !Array.isArray(value);
const isCount = (value: unknown): value is number => Number.isInteger(value) && (value as number) >= 0;
const isStrings = (value: unknown): value is string[] => Array.isArray(value) && value.every((entry) => typeof entry === 'string');
const isCounts = (value: unknown): value is number[] => Array.isArray(value) && value.every(isCount);

/** People are left out: they are rebuilt from the seed, which keeps the save small and valid. */
export function serializeSave(pack: ContentPack, data: SaveData): string {
  const shift = data.shift ? { ...data.shift, cases: undefined } : null;
  return JSON.stringify({ schema: SCHEMA, contentVersion: pack.version, ...data, shift });
}

function readSummary(value: unknown): ShiftSummary | null {
  if (!isRecord(value)) return null;
  const numbers = ['day', 'correct', 'total', 'earnings', 'speedBonus', 'reputationBefore', 'reputationAfter', 'elapsedMs'];
  if (!numbers.every((key) => Number.isFinite(value[key]))) return null;
  if (typeof value['failed'] !== 'boolean' || typeof value['doubled'] !== 'boolean') return null;
  // Older saves have no list of mistakes and no bonus for trust.
  const notes = Array.isArray(value['mistakes']) ? value['mistakes'] : [];
  const trustBonus = Number.isFinite(value['trustBonus']) ? Number(value['trustBonus']) : 0;
  return { ...(value as unknown as ShiftSummary), trustBonus, mistakes: notes.filter(isMistake) };
}

function isMistake(value: unknown): value is MistakeNote {
  return (
    isRecord(value) &&
    ['name', 'archetypeId', 'kind', 'decision', 'correctDecision'].every((key) => typeof value[key] === 'string') &&
    ['storyId', 'ruleId'].every((key) => value[key] === null || typeof value[key] === 'string') &&
    isCount(value['lookSeed'])
  );
}

function readCareer(pack: ContentPack, value: unknown): Career | null {
  if (!isRecord(value)) return null;
  const { seed, day, attempt, money, reputation, upgrades, decorations, stories, guideDone, totals, lastSummary } = value;
  if (!isCount(seed) || !isCount(day) || day < 1 || !isCount(attempt) || !isCount(money) || !isCount(reputation)) return null;
  const fresh = newCareer(pack, seed);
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
    stories: isRecord(stories)
      ? Object.fromEntries(Object.entries(stories).filter((entry): entry is [string, boolean] => typeof entry[1] === 'boolean'))
      : fresh.stories,
    guideDone: guideDone === true,
    totals:
      isRecord(totals) && isCount(totals['correct']) && isCount(totals['judged']) && isCount(totals['shifts'])
        ? { correct: totals['correct'], judged: totals['judged'], shifts: totals['shifts'] }
        : fresh.totals,
    lastSummary: readSummary(lastSummary),
  };
}

function readVerdicts(pack: ContentPack, value: unknown): Verdict[] | null {
  if (!Array.isArray(value)) return null;
  const decisions = pack.decisions.map((entry) => entry.id);
  const valid = value.every(
    (entry: unknown) =>
      isRecord(entry) &&
      decisions.includes(entry['decision'] as string) &&
      typeof entry['correct'] === 'boolean' &&
      ['money', 'speedBonus', 'reputation', 'elapsedMs'].every((key) => Number.isFinite(entry[key])),
  );
  return valid ? (value as Verdict[]) : null;
}

function readShift(pack: ContentPack, value: unknown, career: Career): ShiftState | null {
  if (!isRecord(value)) return null;
  const { day, attempt, seed, index, phase, startReputation, reputation, secondChancesUsed, retriedCase } = value;
  const verdicts = readVerdicts(pack, value['verdicts']);
  if (day !== career.day || attempt !== career.attempt || !isCount(seed) || !isCount(index) || !verdicts) return null;
  if (phase !== 'inspecting' && phase !== 'verdict') return null;
  if (!isCount(startReputation) || !isCount(reputation) || !isCount(secondChancesUsed)) return null;
  if (verdicts.length !== index + (phase === 'verdict' ? 1 : 0)) return null;
  const cases = buildShiftCases(pack, day, seed, shiftContext(career));
  if (index >= cases.length) return null;
  const { hintedCases, chargesUsed, chargedCases } = value;
  return {
    day,
    attempt,
    seed,
    cases,
    index,
    phase,
    startReputation,
    reputation,
    verdicts,
    secondChancesUsed,
    retriedCase: isCount(retriedCase) ? retriedCase : null,
    hintedCases: isCounts(hintedCases) ? hintedCases : [],
    chargesUsed: isCount(chargesUsed) ? chargesUsed : 0,
    chargedCases: isCounts(chargedCases) ? chargedCases : [],
    failed: false,
  };
}

/** Reads a save defensively. `null` means that it cannot be used at all. */
export function parseSave(pack: ContentPack, raw: string): SaveData | null {
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!isRecord(value) || value['schema'] !== SCHEMA) return null;
  const career = readCareer(pack, value['career']);
  if (!career) return null;
  const settings = isRecord(value['settings']) ? value['settings'] : {};
  const flag = (key: 'haptics' | 'timer' | 'sound' | 'music') => {
    const chosen = settings[key];
    return typeof chosen === 'boolean' ? chosen : DEFAULT_SETTINGS[key];
  };
  const { language } = settings;
  const { ageGroup } = value;
  // A shift that was started with older content could contain different people. Start the day again.
  const shift = value['contentVersion'] === pack.version ? readShift(pack, value['shift'], career) : null;
  return {
    career,
    shift,
    guide: shift && isStrings(value['guide']) ? value['guide'] : [],
    settings: {
      language: language === 'tr' || language === 'en' ? language : null,
      haptics: flag('haptics'),
      timer: flag('timer'),
      sound: flag('sound'),
      music: flag('music'),
    },
    ageGroup: ageGroup === 'child' || ageGroup === 'adult' ? ageGroup : null,
  };
}

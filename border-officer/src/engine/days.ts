import { findRule } from './evaluate';
import { createRng, hashSeed } from './rng';
import type { CircularDef, ContentPack, DayDef, ShiftMode } from './types';

export function lastDay(pack: ContentPack): number {
  return pack.days.length;
}

/**
 * The temporary order of a day after the last written one. It depends on the day alone, so
 * everything that knows the day also knows today's rules. All orders are used before one returns.
 */
export function circularOn(pack: ContentPack, day: number): CircularDef | null {
  const { circulars, finale } = pack;
  // The finale has a story instead of an order, and the deck waits for it.
  const turn = day - lastDay(pack) - 1 - (finale !== null && day > finale.day ? 1 : 0);
  if (turn < 0 || day === finale?.day || circulars.length === 0) return null;
  const round = Math.floor(turn / circulars.length);
  const deck = (index: number) => createRng(hashSeed(pack.id, 'circulars', index)).shuffle(circulars);
  const order = deck(round);
  // Never the same order on two days in a row, also when a new round begins.
  if (round > 0 && order.length > 1 && order[0] === deck(round - 1).at(-1)) order.push(...order.splice(0, 1));
  return order[turn % circulars.length] ?? null;
}

/** The shift that is the same for everybody. It follows the rules of a written day. */
function dailyDay(pack: ContentPack): DayDef {
  return { ...pack.daily, newRule: null, fixed: [] };
}

export function planOf(pack: ContentPack, day: number, mode: ShiftMode): DayDef {
  return mode === 'daily' ? dailyDay(pack) : getDay(pack, day);
}

/** Days after the last written one keep the rules and introduce nothing new. */
export function getDay(pack: ContentPack, day: number): DayDef {
  const written = pack.days.find((entry) => entry.day === day);
  if (written) return written;
  const circular = circularOn(pack, day);
  return {
    ...pack.afterLastDay,
    ...(circular?.guilty ? { guilty: circular.guilty } : {}),
    ...(day === pack.finale?.day ? { guilty: pack.finale.guilty } : {}),
    day,
    newRule: null,
    fixed: pack.visits.filter((visit) => visit.day === day),
  };
}

/** Rules that have been introduced and that no temporary order suspends today. */
export function activeRules(pack: ContentPack, day: number): string[] {
  const suspended = circularOn(pack, day)?.suspends ?? [];
  return pack.days
    .filter((entry) => entry.day <= day)
    .flatMap((entry) => (entry.newRule && !suspended.includes(entry.newRule) ? [entry.newRule] : []));
}

/** Decisions that some active rule can lead to. The others stay locked in the interface. */
export function availableDecisions(pack: ContentPack, day: number): string[] {
  const known = pack.days.flatMap((entry) => (entry.newRule && entry.day <= day ? [entry.newRule] : []));
  const reachable = new Set(known.map((ruleId) => findRule(pack, ruleId).decision));
  const mildest = Math.min(...pack.decisions.map((entry) => entry.severity));
  return pack.decisions
    .filter((entry) => entry.severity === mildest || reachable.has(entry.id))
    .map((entry) => entry.id);
}

export function worldOn(pack: ContentPack, day: number): Record<string, number> {
  return Object.fromEntries(
    Object.entries(pack.world).map(([key, { base, perDay }]) => [key, base + perDay * (day - 1)]),
  );
}

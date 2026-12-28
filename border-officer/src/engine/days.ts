import { findRule } from './evaluate';
import type { ContentPack, DayDef } from './types';

export function lastDay(pack: ContentPack): number {
  return pack.days.length;
}

/** Days after the last written one keep every rule and introduce nothing new. */
export function getDay(pack: ContentPack, day: number): DayDef {
  return (
    pack.days.find((entry) => entry.day === day) ?? { ...pack.afterLastDay, day, newRule: null, fixed: [] }
  );
}

export function activeRules(pack: ContentPack, day: number): string[] {
  return pack.days
    .filter((entry) => entry.day <= day)
    .flatMap((entry) => (entry.newRule ? [entry.newRule] : []));
}

/** Decisions that some active rule can lead to. The others stay locked in the interface. */
export function availableDecisions(pack: ContentPack, day: number): string[] {
  const reachable = new Set(activeRules(pack, day).map((ruleId) => findRule(pack, ruleId).decision));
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

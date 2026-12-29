import type { Today } from '@/engine';

const DAY_MS = 86_400_000;
const two = (value: number) => String(value).padStart(2, '0');

/** The player's own calendar day and ISO week. Works without a network, like everything else. */
export function todayOn(now: Date): Today {
  const [year, month, day] = [now.getFullYear(), now.getMonth(), now.getDate()];
  // Whole days in UTC, so that a change to summer time cannot shift anything.
  const midnight = Date.UTC(year, month, day);
  const weekday = (new Date(midnight).getUTCDay() + 6) % 7;
  const thursday = new Date(midnight + (3 - weekday) * DAY_MS);
  const firstDay = Date.UTC(thursday.getUTCFullYear(), 0, 1);
  const week = 1 + Math.floor((thursday.getTime() - firstDay) / DAY_MS / 7);
  return { date: `${year}-${two(month + 1)}-${two(day)}`, week: `${thursday.getUTCFullYear()}-W${two(week)}` };
}

/** Whole days since 1970 of a calendar day such as `2026-12-29`. */
export function dayNumber(date: string): number {
  return Date.parse(`${date}T00:00:00Z`) / DAY_MS;
}

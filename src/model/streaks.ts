import { addDays, dayKey, startOfDay } from './day';

/** Counts active days ending today (or yesterday, since today isn't over yet).
 *  Gentle mode forgives a single missed day between active days, and days on a break don't count either way.
 *  Same as Streaks.current in Models.swift. */
export function currentStreak(active: Set<string>, today: Date, gentle: boolean, resting: (key: string) => boolean = () => false): number {
  let day = startOfDay(today);
  if (!active.has(dayKey(day)) && !resting(dayKey(day))) day = addDays(day, -1);
  let count = 0;
  let misses = 0;
  let steps = 0;
  while (steps < 4000) {
    steps++;
    if (active.has(dayKey(day))) {
      count++;
      misses = 0;
    } else if (!resting(dayKey(day))) {
      misses++;
      if (!gentle || misses > 1) break;
    }
    day = addDays(day, -1);
  }
  return count;
}

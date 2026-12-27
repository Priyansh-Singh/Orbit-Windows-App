// What was planned for the last two weeks and never got done, skipped or moved (Leftovers in Arrange.swift).
// Routines don't count: they come back by themselves.
import { addDays, dateFromKey, dayKey, minuteOfDay } from './day';
import { taskOrder } from './arrange';
import type { AppData, PlanTask } from './types';

export const LOOK_BACK_DAYS = 14;

export interface Leftover {
  task: PlanTask;
  /** The day it was planned for. */
  key: string;
}

export function leftovers(d: Pick<AppData, 'tasks' | 'status'>, now = new Date()): Leftover[] {
  const today = dayKey(now);
  const oldest = dayKey(addDays(dateFromKey(today), -LOOK_BACK_DAYS));
  return d.tasks
    .filter((t) => !t.repeatDays.length && t.date !== undefined && t.date < today && t.date >= oldest && !d.status[t.date]?.[t.id])
    .sort((a, b) => (a.date === b.date ? taskOrder(a, b) : a.date! < b.date! ? 1 : -1))
    .map((task) => ({ task, key: task.date! }));
}

/** What can get in the way of a task. Claude reads the answer at night. */
export const IN_THE_WAY = ['Forgot', 'Too big', 'No energy', 'Distracted', 'Something came up'];

/** The one leftover to ask about: from the newest day that has any, whatever was put off most. One question a day at most. */
export function askWhy(left: Leftover[], game: Record<string, unknown>): Leftover | undefined {
  const newest = left[0]?.key;
  if (!newest || Object.keys(game).some((k) => k.startsWith(`block/${newest}|`))) return undefined;
  const moved = (l: Leftover) => Number(game[`moved/${l.task.id}`]) || 0;
  return left.filter((l) => l.key === newest).sort((a, b) => moved(b) - moved(a))[0];
}

/** The task on its new day. A time that has already gone by today is dropped, so it doesn't start out late. */
export function carriedTo(task: PlanTask, day: string, now = new Date()): PlanTask {
  const out: PlanTask = { ...task, date: day, startDate: day };
  delete out.order;
  if (day === dayKey(now) && out.startMinute !== undefined && out.startMinute < minuteOfDay(now)) {
    delete out.startMinute;
    out.timeOfDay = 'anytime';
  }
  return out;
}

// Routines: the tasks that repeat, folded into one card for each part of the day, so the things
// that are different about a day are easy to find. The iPhone app does the same (Routines in Models.swift).
import { TIMES_OF_DAY, type PlanTask, type TaskStatus, type TimeOfDay } from './types';

export const ROUTINE_TITLE: Record<TimeOfDay, string> = {
  anytime: 'Anytime routine',
  morning: 'Morning routine',
  afternoon: 'Afternoon routine',
  evening: 'Night routine',
};

/** Repeats on two or more days a week. Something weekly, like a Monday meeting, stays out in the open. */
export function isRoutine(task: PlanTask): boolean {
  return new Set(task.repeatDays).size >= 2;
}

/** Splits one part of a day into its routine and everything else. A single repeating task isn't worth folding away. */
export function splitRoutine(tasks: PlanTask[]): { routine: PlanTask[]; rest: PlanTask[] } {
  const routine = tasks.filter(isRoutine);
  if (routine.length < 2) return { routine: [], rest: tasks };
  return { routine, rest: tasks.filter((t) => !isRoutine(t)) };
}

/** A whole day as its routines and its other tasks, both in the order they were given. */
export function groupDay(tasks: PlanTask[]): { routines: { tod: TimeOfDay; tasks: PlanTask[] }[]; rest: PlanTask[] } {
  const routines: { tod: TimeOfDay; tasks: PlanTask[] }[] = [];
  const folded = new Set<string>();
  for (const tod of TIMES_OF_DAY) {
    const { routine } = splitRoutine(tasks.filter((t) => t.timeOfDay === tod));
    if (!routine.length) continue;
    routines.push({ tod, tasks: routine });
    for (const t of routine) folded.add(t.id);
  }
  return { routines, rest: tasks.filter((t) => !folded.has(t.id)) };
}

export interface RoutineState {
  total: number;
  done: number;
  skipped: number;
  finished: boolean;
  /** What to do next: the task that is up next, or else the first one left. */
  next?: PlanTask;
}

export function routineState(tasks: PlanTask[], status: (t: PlanTask) => TaskStatus | undefined, upNext?: string): RoutineState {
  const done = tasks.filter((t) => status(t) === 'done').length;
  const skipped = tasks.filter((t) => status(t) === 'skipped').length;
  const left = tasks.filter((t) => !status(t));
  return { total: tasks.length, done, skipped, finished: left.length === 0, next: left.find((t) => t.id === upNext) ?? left[0] };
}

/** "2 of 7 done · Next: Shower" */
export function routineLine(s: RoutineState): string {
  if (s.finished) return s.skipped ? `${s.done} done · ${s.skipped} skipped` : `All ${s.total} done`;
  const count = s.done || s.skipped ? `${s.done} of ${s.total} done${s.skipped ? ` · ${s.skipped} skipped` : ''}` : `${s.total} tasks`;
  return `${count} · Next: ${s.next?.title ?? ''}`;
}

/** Which routines are open is remembered as a short list of words, like "morning,week". */
export type RoutineSpot = TimeOfDay | 'week';
export const isOpen = (list: string, spot: RoutineSpot) => list.split(',').includes(spot);
export function toggleOpen(list: string, spot: RoutineSpot, open = !isOpen(list, spot)): string {
  const rest = list.split(',').filter((s) => s && s !== spot);
  return (open ? [...rest, spot] : rest).join(',');
}

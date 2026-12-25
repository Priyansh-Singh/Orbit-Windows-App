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
  // Short enough that a phone still shows what's next.
  return `${s.done || s.skipped ? `${s.done} of ${s.total} done` : `${s.total} tasks`} · Next: ${s.next?.title ?? ''}`;
}

/** One part of a day, without what's finished. */
export interface DayPart {
  tod: TimeOfDay;
  /** Its whole routine, for how far along it is, and the tasks of it that still show here. */
  routine: PlanTask[];
  routineHere: PlanTask[];
  rest: PlanTask[];
  /** How many tasks are still to do, folded ones included. */
  left: number;
}

/** What's finished on a day, together at its end. A routine's finished tasks stay together. */
export interface DoneToday {
  routines: { tod: TimeOfDay; tasks: PlanTask[]; total: number }[];
  tasks: PlanTask[];
  done: number;
  skipped: number;
}

/**
 * Finished and skipped tasks move out of their part of the day into Done, so what's left is easy to see.
 * `held` keeps a task where it is for a moment after it's ticked. The iPhone app does the same (Routines.day in Models.swift).
 */
export function splitDone(tasks: PlanTask[], status: (t: PlanTask) => TaskStatus | undefined, grouping: boolean, held: (t: PlanTask) => boolean = () => false): { parts: DayPart[]; done: DoneToday } {
  const gone = (t: PlanTask) => !!status(t) && !held(t);
  const done: DoneToday = { routines: [], tasks: [], done: 0, skipped: 0 };
  const parts = TIMES_OF_DAY.map((tod): DayPart => {
    const all = tasks.filter((t) => t.timeOfDay === tod);
    const routine = grouping ? splitRoutine(all).routine : [];
    const rest = all.filter((t) => !routine.includes(t));
    const finished = routine.filter(gone);
    if (finished.length) done.routines.push({ tod, tasks: finished, total: routine.length });
    done.tasks.push(...rest.filter(gone));
    return { tod, routine, routineHere: routine.filter((t) => !gone(t)), rest: rest.filter((t) => !gone(t)), left: all.filter((t) => !status(t)).length };
  });
  for (const t of tasks) if (gone(t)) done[status(t)!] += 1;
  return { parts, done };
}

/** "DONE (4) · 1 SKIPPED" */
export function doneTitle(d: { done: number; skipped: number }): string {
  if (!d.done) return `Skipped (${d.skipped})`;
  return `Done (${d.done})${d.skipped ? ` · ${d.skipped} skipped` : ''}`;
}

/** Which routines are open is remembered as a short list of words, like "morning,week". */
export type RoutineSpot = TimeOfDay | 'week';
export const isOpen = (list: string, spot: RoutineSpot) => list.split(',').includes(spot);
export function toggleOpen(list: string, spot: RoutineSpot, open = !isOpen(list, spot)): string {
  const rest = list.split(',').filter((s) => s && s !== spot);
  return (open ? [...rest, spot] : rest).join(',');
}

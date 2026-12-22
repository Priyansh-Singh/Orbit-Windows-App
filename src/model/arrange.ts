// The order of a day, and what dragging a task somewhere does to it (Arrange.swift).
// Tasks with a start time sit where their time says. The others sit wherever they're put: their `order` is a
// number on the same scale as minutes after midnight, so one can live between a 9:00 and a 10:00 task.
import { DEFAULT_START, timeMs, timeOfDayFromMinute, type PlanTask, type TimeOfDay } from './types';

/** Tasks nobody has moved come after everything timed, oldest first. */
const UNMOVED = 1e9;

export function sortKey(t: PlanTask): number {
  return t.startMinute ?? t.order ?? UNMOVED + timeMs(t.createdAt) / 1000;
}

export function taskOrder(a: PlanTask, b: PlanTask): number {
  return sortKey(a) - sortKey(b) || timeMs(a.createdAt) - timeMs(b.createdAt);
}

export interface Spot {
  timeOfDay: TimeOfDay;
  startMinute?: number;
  order?: number;
}

const RANGE: Record<TimeOfDay, [number, number]> = { anytime: [0, 1439], morning: [0, 719], afternoon: [720, 1019], evening: [1020, 1439] };

/** Where a task lands when it's dropped into `tod`, after the tasks in `before` and ahead of the ones in `after`. */
export function drop(task: PlanTask, tod: TimeOfDay, before: PlanTask[], after: PlanTask[]): Spot {
  if (task.startMinute === undefined || tod === 'anytime') {
    const lo = before.length ? sortKey(before[before.length - 1]) : undefined;
    const hi = after.length ? sortKey(after[0]) : undefined;
    if (lo === undefined && hi === undefined) return { timeOfDay: tod };
    return { timeOfDay: tod, order: lo === undefined ? hi! - 30 : hi === undefined ? lo + 30 : (lo + hi) / 2 };
  }
  const start = task.startMinute;
  const prev = [...before].reverse().find((t) => t.startMinute !== undefined);
  const next = after.find((t) => t.startMinute !== undefined);
  if (timeOfDayFromMinute(start) === tod && (!prev || prev.startMinute! <= start) && (!next || start <= next.startMinute!)) return { timeOfDay: tod, startMinute: start };
  const round = (n: number) => Math.round(n / 5) * 5;
  let at = prev ? prev.startMinute! + prev.minutes : next ? next.startMinute! - task.minutes : DEFAULT_START[tod];
  if (next && at > next.startMinute!) at = prev ? round((prev.startMinute! + next.startMinute!) / 2) : next.startMinute!;
  const [from, to] = RANGE[tod];
  return { timeOfDay: tod, startMinute: Math.max(from, Math.min(to, at)) };
}

export function placed(task: PlanTask, spot: Spot): PlanTask {
  const out: PlanTask = { ...task, timeOfDay: spot.timeOfDay };
  delete out.startMinute;
  delete out.order;
  if (spot.startMinute !== undefined) out.startMinute = spot.startMinute;
  if (spot.order !== undefined) out.order = spot.order;
  return out;
}

/** Whether a drop changes when the task happens, and not only its place among the others. */
export const changesTime = (task: PlanTask, spot: Spot) => task.timeOfDay !== spot.timeOfDay || task.startMinute !== spot.startMinute;

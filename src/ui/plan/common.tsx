// Shared bits of the plan views: task colours and what a click on a task does.
import { useRef } from 'preact/hooks';
import { dayKey, duration, timeString } from '../../model/day';
import { store } from '../../model/store';
import type { PlanTask } from '../../model/types';
import { pastel } from '../art';
import { ui } from '../state';

export function taskColors(color: number) {
  return { background: pastel(color, 0.12), borderColor: pastel(color, 0.34) };
}

export function badgeColor(color: number) {
  return pastel(color, 0.26);
}

export function taskMeta(task: PlanTask): string {
  const parts: string[] = [];
  if (task.startMinute !== undefined) parts.push(`${timeString(task.startMinute)} – ${timeString((task.startMinute + task.minutes) % (24 * 60))}`);
  else parts.push(duration(task.minutes));
  if (task.subtasks.length) parts.push(`${task.subtasks.length} step${task.subtasks.length === 1 ? '' : 's'}`);
  if (task.repeatDays.length) parts.push('repeats');
  return parts.join(' · ');
}

export function finish(task: PlanTask, key: string) {
  if (store.toggleDone(task, key)) ui.celebrate();
}

export function openMenu(task: PlanTask, key: string, e: { clientX: number; clientY: number; preventDefault(): void; stopPropagation(): void }) {
  e.preventDefault();
  e.stopPropagation();
  ui.set({ menu: { task, key, x: e.clientX, y: e.clientY } });
}

/** One click finishes a task, a double click skips it. */
export function useTaskClicks(task: PlanTask, key: string) {
  const timer = useRef<ReturnType<typeof setTimeout>>();
  return {
    onClick: (e: MouseEvent) => {
      e.stopPropagation();
      if (e.detail > 1) return;
      clearTimeout(timer.current);
      timer.current = setTimeout(() => finish(task, key), 240);
    },
    onDblClick: (e: MouseEvent) => {
      e.stopPropagation();
      clearTimeout(timer.current);
      store.toggleSkip(task, key);
    },
    onContextMenu: (e: MouseEvent) => openMenu(task, key, e),
  };
}

export function matches(task: PlanTask, search: string): boolean {
  const q = search.trim().toLowerCase();
  if (!q) return true;
  return task.title.toLowerCase().includes(q) || task.notes.toLowerCase().includes(q) || task.subtasks.some((s) => s.title.toLowerCase().includes(q));
}

export const todayKey = () => dayKey(new Date());

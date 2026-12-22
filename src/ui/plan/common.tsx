// Shared bits of the plan views: task colours and what a click on a task does.
import { dayKey } from '../../model/day';
import { store } from '../../model/store';
import type { PlanTask } from '../../model/types';
import { ui } from '../state';

export function finish(task: PlanTask, key: string) {
  if (store.toggleDone(task, key)) ui.celebrate();
}

export function openMenu(task: PlanTask, key: string, e: { clientX: number; clientY: number; preventDefault(): void; stopPropagation(): void }) {
  e.preventDefault();
  e.stopPropagation();
  ui.set({ menu: { task, key, x: e.clientX, y: e.clientY } });
}

export function openDetail(task: PlanTask, key: string) {
  ui.set({ detail: { id: task.id, key } });
}

export function matches(task: PlanTask, search: string): boolean {
  const q = search.trim().toLowerCase();
  if (!q) return true;
  if (q.startsWith('#')) return !!task.tags?.some((t) => t.toLowerCase().startsWith(q.slice(1)));
  return !!task.tags?.some((t) => t.toLowerCase().includes(q)) || task.title.toLowerCase().includes(q) || task.notes.toLowerCase().includes(q) || task.subtasks.some((s) => s.title.toLowerCase().includes(q));
}

export const todayKey = () => dayKey(new Date());

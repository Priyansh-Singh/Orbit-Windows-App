// Shared bits of the plan views: task colours and what a click on a task does.
import { dayKey } from '../../model/day';
import { store } from '../../model/store';
import type { PlanTask } from '../../model/types';
import { ui } from '../state';

export function finish(task: PlanTask, key: string) {
  if (!store.toggleDone(task, key)) return;
  ui.celebrate();
  ui.showPaid(task.id, key);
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

/** What a task is worth, or what it paid once it's done. A rough price has a wave in front of it. */
export function Points({ id, day }: { id: string; day?: string }) {
  const { prices, paid } = store.game;
  const got = day ? paid[`${day}|${id}`] : undefined;
  const price = prices[id];
  if (got && got.part === undefined) return <span class="pts got" title={got.half ? 'Half, for the same thing again' : 'What it paid'}>+{got.p}</span>;
  if (!price) return null;
  if (price.big) return <span class="pts big" title={`Fills the whole day, so it counts as a good day and a half.${price.why ? ` ${price.why}.` : ''}`}>Big day</span>;
  return <span class={`pts ${price.rough ? 'rough' : ''}`} title={`${price.p} ${price.p === 1 ? 'point' : 'points'}${price.why ? `. ${price.why}` : price.rough ? '. A rough guess, until Claude looks at it' : ''}`}>{price.rough ? `~${price.p}` : price.p}</span>;
}

export const todayKey = () => dayKey(new Date());

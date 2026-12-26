// Finished to-dos, sorted by the day they were finished. The iPhone app does the same (TodoList.doneDays in Models.swift).
import { dateFromKey, dayKey, shortTitle } from './day';
import type { TodoItem } from './types';

export interface DoneDay {
  key: string;
  title: string;
  items: TodoItem[];
}

/** Newest day first, and the last thing you finished first within it. Items an old Orbit finished without a time come last. */
export function doneDays(items: TodoItem[]): DoneDay[] {
  const days = new Map<string, TodoItem[]>();
  for (const item of items) {
    if (!item.done) continue;
    const at = item.doneAt ? new Date(item.doneAt) : undefined;
    const key = at && !isNaN(+at) ? dayKey(at) : '';
    days.set(key, [...(days.get(key) ?? []), item]);
  }
  return [...days]
    .sort(([a], [b]) => (a < b ? 1 : -1))
    .map(([key, list]) => ({ key, title: key ? shortTitle(dateFromKey(key)) : 'Earlier', items: list.sort((a, b) => (b.doneAt ?? '').localeCompare(a.doneAt ?? '')) }));
}

// What the add page and the quick add bar are filling in, whether it ends up as a task on a day
// or an item on a list (EntryDraft in TaskSheets.swift).
import { guessEmoji, guessMinutes } from './catalog';
import { dateFromKey, dayKey } from './day';
import { store as appStore, type AppStore } from './store';
import { cleanTags, isoNow, newId, timeOfDayFromMinute, type PlanTask, type Priority, type Subtask, type TimeOfDay, type TodoItem } from './types';

export interface EntryDraft {
  source: { kind: 'new' } | { kind: 'task'; task: PlanTask } | { kind: 'item'; item: TodoItem; listId: string };
  /** The list it goes on. Without one it goes on a day. */
  listId?: string;
  title: string;
  emoji: string;
  emojiTouched: boolean;
  color: number;
  /** Nothing until it's chosen: then a task's length is guessed from its title, and an item has none. */
  minutes?: number;
  notes: string;
  steps: Subtask[];
  day: string;
  timeOfDay: TimeOfDay;
  startMinute?: number;
  repeatDays: number[];
  priority: Priority;
  tags: string[];
  /** Starts the focus timer by itself at the start time. */
  autoStart: boolean;
  /** The goal it's for. Undefined: nobody has said, so what's there stays as it is. */
  goal?: string | null;
}

const blank = (): EntryDraft => ({
  source: { kind: 'new' }, title: '', emoji: '✨', emojiTouched: false, color: Math.floor(Math.random() * 10), notes: '', steps: [],
  day: dayKey(new Date()), timeOfDay: 'anytime', repeatDays: [], priority: 'none', tags: [], autoStart: false,
});

export const draftForDay = (day: string, timeOfDay: TimeOfDay = 'anytime', startMinute?: number): EntryDraft => ({ ...blank(), day, timeOfDay, startMinute });

export const draftForList = (listId: string, priority: Priority): EntryDraft => ({ ...blank(), emoji: '📝', listId, priority });

export const draftFromTask = (task: PlanTask, day: string): EntryDraft => ({
  ...blank(), source: { kind: 'task', task }, title: task.title, emoji: task.emoji, emojiTouched: true, color: task.color, minutes: task.minutes,
  notes: task.notes, steps: task.subtasks, day: task.repeatDays.length ? day : task.date ?? day, timeOfDay: task.timeOfDay, startMinute: task.startMinute, repeatDays: task.repeatDays, tags: task.tags ?? [], autoStart: !!task.autoStart,
});

export const draftFromItem = (item: TodoItem, listId: string): EntryDraft => ({
  ...blank(), source: { kind: 'item', item, listId }, listId, title: item.title, emoji: item.emoji, emojiTouched: true, minutes: item.minutes,
  notes: item.notes ?? '', steps: item.subtasks ?? [], priority: item.priority, tags: item.tags ?? [],
});

export const isNewDraft = (d: EntryDraft) => d.source.kind === 'new';
export const wasRepeating = (d: EntryDraft) => d.source.kind === 'task' && d.source.task.repeatDays.length > 0;
export const draftMinutes = (d: EntryDraft) => d.minutes ?? guessMinutes(d.title);

/** Typing a title picks a fitting emoji, until one is chosen by hand. */
export const withTitle = (d: EntryDraft, title: string): EntryDraft => ({ ...d, title, emoji: d.emojiTouched ? d.emoji : guessEmoji(title, d.listId ? '📝' : '✨') });

export function draftToTask(d: EntryDraft): PlanTask {
  const base: PlanTask = d.source.kind === 'task' ? structuredClone(d.source.task) : {
    id: newId(), title: '', emoji: '', color: 0, minutes: 15, timeOfDay: 'anytime', repeatDays: [], startDate: d.day, excludedDates: [], notes: '', subtasks: [], createdAt: isoNow(),
  };
  const task: PlanTask = {
    ...base, title: d.title.trim(), emoji: d.emoji, color: d.color, minutes: draftMinutes(d), repeatDays: d.repeatDays, notes: d.notes.trim(),
    subtasks: d.steps.filter((s) => s.title.trim()), timeOfDay: d.startMinute === undefined ? d.timeOfDay : timeOfDayFromMinute(d.startMinute),
  };
  if (d.startMinute === undefined) delete task.startMinute;
  else task.startMinute = d.startMinute;
  const tags = cleanTags(d.tags);
  if (tags.length) task.tags = tags;
  else delete task.tags;
  if (d.autoStart && task.startMinute !== undefined) task.autoStart = true;
  else delete task.autoStart;
  // A hand-picked place only means something in the part of the day where it was picked.
  if (task.startMinute !== undefined || task.timeOfDay !== base.timeOfDay) delete task.order;
  if (d.repeatDays.length) {
    delete task.date;
    if (!wasRepeating(d)) task.startDate = d.day;
  } else {
    // A routine that becomes a one-off lands on the day it was opened from.
    task.date = d.day;
    task.startDate = d.day;
    delete task.endDate;
  }
  return task;
}

export function draftToItem(d: EntryDraft): TodoItem {
  const old = d.source.kind === 'item' ? d.source.item : undefined;
  const item: TodoItem = { id: old?.id ?? newId(), title: d.title.trim(), emoji: d.emoji, priority: d.priority, done: old?.done ?? false, createdAt: old?.createdAt ?? isoNow() };
  if (old?.doneAt) item.doneAt = old.doneAt;
  const steps = d.steps.filter((s) => s.title.trim());
  if (d.minutes !== undefined) item.minutes = d.minutes;
  if (d.notes.trim()) item.notes = d.notes.trim();
  if (steps.length) item.subtasks = steps;
  const tags = cleanTags(d.tags);
  if (tags.length) item.tags = tags;
  return item;
}

/** Saves the draft where it belongs now, taking it out of where it was. */
export function saveDraft(d: EntryDraft, store: AppStore = appStore): PlanTask | undefined {
  if (!d.title.trim()) return undefined;
  // It may move from a list to a day, or back. Its price and its goal go with it.
  const from = d.source.kind === 'task' ? d.source.task.id : d.source.kind === 'item' ? d.source.item.id : undefined;
  if (d.listId) {
    const item = draftToItem(d);
    if (d.source.kind === 'item') store.saveItem(item, d.source.listId, d.listId);
    else store.putItem(item, d.listId, from);
    if (d.source.kind === 'task') store.deleteTask(d.source.task);
    store.setGoal(item.id, d.goal);
    return undefined;
  }
  const task = draftToTask(d);
  if (d.source.kind === 'task') store.updateTask(task);
  else store.addTask(task, from);
  if (d.source.kind === 'item') store.deleteItem(d.source.item.id, d.source.listId);
  store.setGoal(task.id, d.goal);
  return task;
}

export const draftDay = (d: EntryDraft) => dateFromKey(d.day);

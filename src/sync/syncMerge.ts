// The three-way merge from Orbit 1 (Orbit/Model/SyncMerge.swift). Sync format 2 still uses it in two places:
// for changes made while a sync round was running, and to combine twin routines when merging two devices.
import { encodeItem, encodeMood, encodeTask, newId, type AppData, type MoodEntry, type PlanTask, type TaskStatus, type TodoItem, type TodoList } from '../model/types';
import { jsonEqual } from './json';

type Eq<V> = (a: V | undefined, b: V | undefined) => boolean;

const plainEq = <V>(a: V | undefined, b: V | undefined) => jsonEqual(a, b);

function mergeValue<T>(base: T | undefined, local: T, remote: T, eq: Eq<T> = plainEq): T {
  if (eq(local, remote)) return local;
  if (base !== undefined && eq(local, base)) return remote;
  return local;
}

function mergeDictionary<V>(base: Map<string, V>, local: Map<string, V>, remote: Map<string, V>, eq: Eq<V> = plainEq): Map<string, V> {
  const out = new Map<string, V>();
  for (const key of new Set([...base.keys(), ...local.keys(), ...remote.keys()])) {
    const b = base.get(key);
    const l = local.get(key);
    const r = remote.get(key);
    let chosen: V | undefined;
    if (eq(l, r)) chosen = l;
    else if (eq(l, b)) chosen = r;
    else if (eq(r, b)) chosen = l;
    else chosen = l ?? r;
    if (chosen !== undefined) out.set(key, chosen);
  }
  return out;
}

function mergeSet(base: Set<string>, local: Set<string>, remote: Set<string>): Set<string> {
  const removed = new Set<string>();
  for (const x of base) if (!local.has(x) || !remote.has(x)) removed.add(x);
  const out = new Set<string>();
  for (const x of [...local, ...remote]) if (!removed.has(x)) out.add(x);
  return out;
}

function mergeRecords<T>(base: T[], local: T[], remote: T[], id: (t: T) => string, eq: Eq<T>): T[] {
  const index = (items: T[]) => {
    const out = new Map<string, T>();
    for (const item of items) if (!out.has(id(item))) out.set(id(item), item);
    return out;
  };
  const merged = mergeDictionary(index(base), index(local), index(remote), eq);
  // The folder's order wins so every device converges on the same order (no endless rewrites).
  const seen = new Set<string>();
  const out: T[] = [];
  for (const item of [...remote, ...local]) {
    const key = id(item);
    if (seen.has(key)) continue;
    seen.add(key);
    const value = merged.get(key);
    if (value !== undefined) out.push(value);
  }
  return out;
}

const taskEq: Eq<PlanTask> = (a, b) => (a && b ? jsonEqual(encodeTask(a), encodeTask(b)) : a === b);
const moodEq: Eq<MoodEntry> = (a, b) => (a && b ? jsonEqual(encodeMood(a), encodeMood(b)) : a === b);

interface Placed {
  listId: string;
  item: TodoItem;
}

function mergeLists(base: TodoList[], local: TodoList[], remote: TodoList[]): TodoList[] {
  const headers = (lists: TodoList[]) => lists.map((l) => ({ ...l, items: [] as TodoItem[] }));
  const placed = (lists: TodoList[]): Placed[] => lists.flatMap((l) => l.items.map((item) => ({ listId: l.id, item })));
  const out = mergeRecords(headers(base), headers(local), headers(remote), (l) => l.id, plainEq);
  const placedEq: Eq<Placed> = (a, b) => (a && b ? a.listId === b.listId && jsonEqual(encodeItem(a.item), encodeItem(b.item)) : a === b);
  for (const entry of mergeRecords(placed(base), placed(local), placed(remote), (p) => p.item.id, placedEq)) {
    const list = out.find((l) => l.id === entry.listId);
    if (list) list.items.push(entry.item);
  }
  if (!out.some((l) => l.isDefault)) out.unshift({ id: newId(), name: 'To-do', emoji: '✅', isDefault: true, items: [] });
  return out;
}

function mergeCounters(base: Record<string, number> | undefined, local: Record<string, number>, remote: Record<string, number>): Record<string, number> {
  const out: Record<string, number> = {};
  for (const key of new Set([...Object.keys(local), ...Object.keys(remote)])) {
    const l = local[key] ?? 0;
    const r = remote[key] ?? 0;
    const value = base ? l + r - (base[key] ?? 0) : Math.max(l, r);
    if (value > 0) out[key] = value;
  }
  return out;
}

const flattenStatuses = (s: Record<string, Record<string, TaskStatus>>) => {
  const out = new Map<string, TaskStatus>();
  for (const [day, entries] of Object.entries(s)) for (const [id, v] of Object.entries(entries)) out.set(day + '|' + id, v);
  return out;
};

const unflattenStatuses = (m: Map<string, TaskStatus>) => {
  const out: Record<string, Record<string, TaskStatus>> = {};
  for (const [key, v] of m) {
    const bar = key.indexOf('|');
    if (bar < 0) continue;
    (out[key.slice(0, bar)] ??= {})[key.slice(bar + 1)] = v;
  }
  return out;
};

const flattenChecks = (c: Record<string, string[]>) => {
  const out = new Set<string>();
  for (const [key, ids] of Object.entries(c)) for (const id of ids) out.add(key + '|' + id);
  return out;
};

const unflattenChecks = (s: Set<string>) => {
  const out: Record<string, string[]> = {};
  for (const entry of s) {
    const cut = entry.lastIndexOf('|');
    if (cut < 0) continue;
    (out[entry.slice(0, cut)] ??= []).push(entry.slice(cut + 1));
  }
  for (const k of Object.keys(out)) out[k].sort();
  return out;
};

const toMap = <V>(o: Record<string, V>) => new Map(Object.entries(o));
const fromMap = <V>(m: Map<string, V>) => Object.fromEntries(m) as Record<string, V>;

/** Every install starts with its own "To-do" list. Treat both as the same list. */
export function aligningDefaultList(data: AppData, reference: AppData): AppData {
  const target = reference.lists.find((l) => l.isDefault)?.id;
  const index = data.lists.findIndex((l) => l.isDefault);
  if (!target || index < 0 || data.lists[index].id === target) return data;
  const copy = structuredClone(data);
  copy.lists[index].id = target;
  return copy;
}

/** When two devices both went through onboarding, they have the same routines with different ids.
 *  Keep this device's copy and move the other device's check-offs onto it. */
export function dedupingRoutines(remote: AppData, local: AppData): AppData {
  const mapping = new Map<string, string>();
  const sameDays = (a: number[], b: number[]) => {
    const sa = new Set(a);
    const sb = new Set(b);
    return sa.size === sb.size && [...sa].every((d) => sb.has(d));
  };
  for (const task of remote.tasks) {
    if (!task.repeatDays.length) continue;
    const twin = local.tasks.find(
      (t) => t.repeatDays.length > 0 && t.id !== task.id && t.title === task.title && t.timeOfDay === task.timeOfDay && sameDays(t.repeatDays, task.repeatDays),
    );
    if (twin) mapping.set(task.id, twin.id);
  }
  if (!mapping.size) return remote;
  const copy = structuredClone(remote);
  copy.tasks = copy.tasks.filter((t) => !mapping.has(t.id));
  const status: Record<string, Record<string, TaskStatus>> = {};
  for (const [day, entries] of Object.entries(remote.status)) {
    const moved: Record<string, TaskStatus> = {};
    for (const [id, v] of Object.entries(entries)) moved[mapping.get(id) ?? id] = v;
    status[day] = moved;
  }
  copy.status = status;
  copy.subtaskDone = {};
  for (const [key, ids] of Object.entries(remote.subtaskDone)) {
    const parts = key.split('|');
    if (parts.length !== 2 || !mapping.has(parts[1])) copy.subtaskDone[key] = [...ids];
  }
  return copy;
}

/** With a `base` this is a three-way merge: a change made on only one side is kept, and when both changed
 *  the same thing, `local` wins (an edit always beats a delete). Without a base it keeps everything. */
export function mergeV1(baseIn: AppData | undefined, local: AppData, incoming: AppData): AppData {
  let remote = aligningDefaultList(incoming, local);
  const base = baseIn ? aligningDefaultList(baseIn, local) : undefined;
  if (!base) remote = dedupingRoutines(remote, local);

  const out = structuredClone(local);
  out.userName = !local.userName ? remote.userName : mergeValue(base?.userName, local.userName, remote.userName);
  out.onboarded = local.onboarded || remote.onboarded;
  out.tasks = structuredClone(mergeRecords(base?.tasks ?? [], local.tasks, remote.tasks, (t) => t.id, taskEq));
  out.status = unflattenStatuses(mergeDictionary(flattenStatuses(base?.status ?? {}), flattenStatuses(local.status), flattenStatuses(remote.status)));
  out.subtaskDone = unflattenChecks(mergeSet(flattenChecks(base?.subtaskDone ?? {}), flattenChecks(local.subtaskDone), flattenChecks(remote.subtaskDone)));
  out.lists = structuredClone(mergeLists(base?.lists ?? [], local.lists, remote.lists));
  out.moods = fromMap(mergeDictionary(toMap(base?.moods ?? {}), toMap(local.moods), toMap(remote.moods), moodEq));
  out.activeDays = [...mergeSet(new Set(base?.activeDays ?? []), new Set(local.activeDays), new Set(remote.activeDays))].sort();
  out.unlockedMilestones = [...new Set([...local.unlockedMilestones, ...remote.unlockedMilestones])].sort((a, b) => a - b);
  out.bestStreak = Math.max(local.bestStreak, remote.bestStreak);
  out.totalCompleted = base ? Math.max(0, local.totalCompleted + remote.totalCompleted - base.totalCompleted) : Math.max(local.totalCompleted, remote.totalCompleted);
  out.focusMinutes = mergeCounters(base?.focusMinutes, local.focusMinutes, remote.focusMinutes);
  out.proposals = fromMap(mergeDictionary(toMap(base?.proposals ?? {}), toMap(local.proposals), toMap(remote.proposals)));
  out.game = fromMap(mergeDictionary(toMap(base?.game ?? {}), toMap(local.game), toMap(remote.game), jsonEqual));
  return out;
}

/** The part of the data that's shared between devices (per-device fields reset). */
export function shared(data: AppData): Omit<AppData, 'settings' | 'dismissedTips'> {
  const { settings: _s, dismissedTips: _d, ...rest } = data;
  void _s;
  void _d;
  return rest;
}

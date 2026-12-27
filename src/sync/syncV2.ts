// Sync format 2: one file per device, a time on every record, deletions written down.
// The rules are in the iPhone repo's docs/sync-v2.md; this is a port of Orbit/Model/SyncV2.swift
// and must give the same result from the same files.
import { isGameKey } from '../game/rules';
import { dayKey } from '../model/day';
import {
  cloneData, decodeItem, decodeListRecord, decodeMood, decodeTask, defaultList, emptyData, encodeItem, encodeListRecord,
  encodeMood, encodeTask, timeMs, type AppData, type PlanTask, type TaskStatus, type TodoItem, type TodoList,
} from '../model/types';
import { isoTime, jsonEqual, parseTime, type Json } from './json';
import { dedupingRoutines, mergeV1 } from './syncMerge';

export const FORMAT = 2;
export const LEGACY_ID = 'legacy';
export const DEFAULT_LIST_KEY = 'default';

export interface SyncRecord {
  /** Milliseconds since 1970. */
  at: number;
  value?: Json;
  deleted?: true;
  seen?: number;
}

export interface SyncDeviceInfo {
  id: string;
  name: string;
  app: string;
}

export interface SyncDeviceFile {
  format: number;
  device: SyncDeviceInfo;
  savedAt: number;
  records: Record<string, SyncRecord>;
}

export interface SyncTotals {
  completed: number;
  focus: Record<string, number>;
  best: number;
}

/** What a device keeps for itself, outside the sync folder. */
export interface SyncLocalState {
  deviceId: string;
  /** Exactly what this device's file holds. */
  own: Record<string, SyncRecord>;
  /** The merged records the local data matched after the last sync (counters aside). */
  lastMerged: Record<string, Json>;
  /** When each of those was made, for a deletion's `seen`. */
  lastMergedAt: Record<string, number>;
  lastTotals: SyncTotals;
}

export type ConnectChoice = 'useFolderCopy' | 'mergeBoth' | 'keepThisDevice';

export interface SyncCounters {
  completed: Record<string, number>;
  focus: Record<string, Record<string, number>>;
  best: Record<string, number>;
}

export function newState(deviceId: string): SyncLocalState {
  return { deviceId, own: {}, lastMerged: {}, lastMergedAt: {}, lastTotals: { completed: 0, focus: {}, best: 0 } };
}

export const isDeleted = (r: SyncRecord) => r.deleted === true;

/** Cut to whole milliseconds, the precision the files keep. */
export const rounded = (ms: number) => Math.floor(ms);

// MARK: Coding the files

export class SyncFormatError extends Error {
  constructor(public kind: 'newerFormat' | 'unreadable', public fileName: string) {
    super(kind === 'newerFormat' ? 'Your sync files were saved by a newer Orbit. Update Orbit on this PC.' : `Couldn't read ${fileName}. Nothing was changed.`);
  }
}

function encodeRecord(r: SyncRecord): Record<string, unknown> {
  const out: Record<string, unknown> = { at: isoTime(r.at) };
  if (r.value !== undefined) out.value = r.value;
  if (r.deleted) out.deleted = true;
  if (r.seen !== undefined) out.seen = isoTime(r.seen);
  return out;
}

export function encodeDeviceFile(file: SyncDeviceFile): Record<string, unknown> {
  const records: Record<string, unknown> = {};
  for (const [key, r] of Object.entries(file.records)) records[key] = encodeRecord(r);
  return { format: file.format, device: { ...file.device }, savedAt: isoTime(file.savedAt), records };
}

/** Reads a device file the way Swift's decoder does: any malformed part makes the whole file unreadable. */
export function decodeDeviceFile(raw: unknown, name: string): SyncDeviceFile {
  const bad = () => new SyncFormatError('unreadable', name);
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw bad();
  const o = raw as Record<string, unknown>;
  if (typeof o.format === 'number' && o.format > FORMAT) throw new SyncFormatError('newerFormat', name);
  const device = o.device as Record<string, unknown> | undefined;
  if (typeof o.format !== 'number' || !device || typeof device !== 'object') throw bad();
  if (typeof device.id !== 'string' || typeof device.name !== 'string' || typeof device.app !== 'string') throw bad();
  const savedAt = parseTime(o.savedAt);
  if (Number.isNaN(savedAt) || !o.records || typeof o.records !== 'object' || Array.isArray(o.records)) throw bad();
  const records: Record<string, SyncRecord> = {};
  for (const [key, value] of Object.entries(o.records as Record<string, unknown>)) {
    if (!value || typeof value !== 'object' || Array.isArray(value)) throw bad();
    const r = value as Record<string, unknown>;
    const at = parseTime(r.at);
    if (Number.isNaN(at)) throw bad();
    const record: SyncRecord = { at };
    if (r.value !== undefined && r.value !== null) record.value = r.value as Json;
    if (r.deleted !== undefined && r.deleted !== null) {
      if (typeof r.deleted !== 'boolean') throw bad();
      if (r.deleted) record.deleted = true;
    }
    if (r.seen !== undefined && r.seen !== null) {
      const seen = parseTime(r.seen);
      if (Number.isNaN(seen)) throw bad();
      record.seen = seen;
    }
    records[key] = record;
  }
  return { format: o.format, device: { id: device.id, name: device.name, app: device.app }, savedAt, records };
}

export function encodeState(s: SyncLocalState): Record<string, unknown> {
  const own: Record<string, unknown> = {};
  for (const [k, r] of Object.entries(s.own)) own[k] = encodeRecord(r);
  const lastMergedAt: Record<string, string> = {};
  for (const [k, t] of Object.entries(s.lastMergedAt)) lastMergedAt[k] = isoTime(t);
  return { deviceId: s.deviceId, own, lastMerged: s.lastMerged, lastMergedAt, lastTotals: s.lastTotals };
}

export function decodeState(raw: unknown): SyncLocalState | undefined {
  try {
    const o = raw as Record<string, unknown>;
    if (!o || typeof o.deviceId !== 'string') return undefined;
    const file = decodeDeviceFile({ format: FORMAT, device: { id: o.deviceId, name: '', app: '' }, savedAt: isoTime(0), records: o.own ?? {} }, 'state');
    const lastMergedAt: Record<string, number> = {};
    for (const [k, v] of Object.entries((o.lastMergedAt as Record<string, unknown>) ?? {})) {
      const t = parseTime(v);
      if (!Number.isNaN(t)) lastMergedAt[k] = t;
    }
    const totals = (o.lastTotals as Partial<SyncTotals>) ?? {};
    return {
      deviceId: o.deviceId,
      own: file.records,
      lastMerged: ((o.lastMerged as Record<string, Json>) ?? {}),
      lastMergedAt,
      lastTotals: { completed: totals.completed ?? 0, focus: totals.focus ?? {}, best: totals.best ?? 0 },
    };
  } catch {
    return undefined;
  }
}

// MARK: Records

/** Every shared record of the data, by key. Counters and per-device settings are left out. */
export function flatten(data: AppData): Record<string, Json> {
  const out: Record<string, Json> = {};
  if (data.userName) out['profile/name'] = data.userName;
  if (data.onboarded) out['profile/onboarded'] = true;
  for (const task of data.tasks) out['task/' + task.id] = encodeTask(task) as Json;
  for (const [day, entries] of Object.entries(data.status)) {
    for (const [taskId, status] of Object.entries(entries)) out[`status/${day}|${taskId}`] = status;
  }
  for (const [key, ids] of Object.entries(data.subtaskDone)) {
    for (const id of ids) out[`subtask/${key}|${id}`] = true;
  }
  let usedDefault = false;
  data.lists.forEach((list, index) => {
    let listKey: string;
    if (list.isDefault && !usedDefault) {
      listKey = DEFAULT_LIST_KEY;
      usedDefault = true;
    } else {
      listKey = list.id;
    }
    const record = { id: list.id, name: list.name, emoji: list.emoji, isDefault: listKey === DEFAULT_LIST_KEY, order: index } as const;
    out['list/' + listKey] = encodeListRecord(list.templateId !== undefined ? { ...record, templateId: list.templateId } : record) as Json;
    list.items.forEach((item, position) => {
      out[`item/${listKey}/${item.id}`] = { ...encodeItem(item), order: position } as Json;
    });
  });
  for (const [day, mood] of Object.entries(data.moods)) out['mood/' + day] = encodeMood(mood) as Json;
  for (const day of data.activeDays) out['active/' + day] = true;
  for (const days of data.unlockedMilestones) out[`milestone/${days}`] = true;
  for (const [key, decision] of Object.entries(data.proposals)) out['proposal/' + key] = decision;
  for (const [key, value] of Object.entries(data.game)) out[key] = value as Json;
  return out;
}

const cmp = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

/** Builds the app's data from merged records. Settings and tips come from `template`, this device's own. */
export function materialize(values: Record<string, Json>, counters: SyncCounters, template: AppData): AppData {
  const out = emptyData();
  out.settings = { ...template.settings };
  out.dismissedTips = [...template.dismissedTips];
  if (typeof values['profile/name'] === 'string') out.userName = values['profile/name'] as string;
  out.onboarded = values['profile/onboarded'] === true || template.onboarded;

  const today = dayKey(new Date());
  const tasks: PlanTask[] = [];
  const status: Record<string, Record<string, TaskStatus>> = {};
  const checks: Record<string, string[]> = {};
  const lists: { key: string; record: NonNullable<ReturnType<typeof decodeListRecord>> }[] = [];
  const items: Record<string, { order: number; item: TodoItem }[]> = {};
  const active: string[] = [];
  const milestones: number[] = [];

  for (const [key, value] of Object.entries(values)) {
    const slash = key.indexOf('/');
    if (slash < 0) continue;
    const kind = key.slice(0, slash);
    const rest = key.slice(slash + 1);
    switch (kind) {
      case 'task': {
        const task = decodeTask(value, today);
        if (task) tasks.push(task);
        break;
      }
      case 'status': {
        const bar = rest.indexOf('|');
        if (bar > 0 && (value === 'done' || value === 'skipped')) (status[rest.slice(0, bar)] ??= {})[rest.slice(bar + 1)] = value;
        break;
      }
      case 'subtask': {
        const p = rest.split('|');
        if (p.length === 3) (checks[p[0] + '|' + p[1]] ??= []).push(p[2]);
        break;
      }
      case 'list': {
        const record = decodeListRecord(value);
        if (record) lists.push({ key: rest, record });
        break;
      }
      case 'item': {
        const cut = rest.indexOf('/');
        if (cut < 0) break;
        const item = decodeItem(value);
        if (!item) break;
        let order = 0;
        const raw = value as Record<string, unknown>;
        if (raw && typeof raw === 'object' && typeof raw.order === 'number') order = Math.trunc(raw.order);
        (items[rest.slice(0, cut)] ??= []).push({ order, item });
        break;
      }
      case 'mood': {
        const mood = decodeMood(value);
        if (mood) out.moods[rest] = mood;
        break;
      }
      case 'active':
        active.push(rest);
        break;
      case 'milestone': {
        const n = Number(rest);
        if (Number.isInteger(n) && /^-?\d+$/.test(rest)) milestones.push(n);
        break;
      }
      case 'proposal':
        if (value === 'added' || value === 'dismissed') out.proposals[rest] = value;
        break;
      default:
        if (isGameKey(key)) out.game[key] = value;
    }
  }

  out.tasks = tasks.sort((a, b) => {
    const ta = timeMs(a.createdAt);
    const tb = timeMs(b.createdAt);
    return ta !== tb ? ta - tb : cmp(a.id, b.id);
  });
  out.status = status;
  out.subtaskDone = {};
  for (const [k, ids] of Object.entries(checks)) out.subtaskDone[k] = ids.sort(cmp);

  const sortedItems = (key: string): TodoItem[] =>
    (items[key] ?? [])
      .sort((a, b) => {
        if (a.order !== b.order) return a.order - b.order;
        const ta = timeMs(a.item.createdAt);
        const tb = timeMs(b.item.createdAt);
        if (ta !== tb) return ta - tb;
        return cmp(a.item.id, b.item.id);
      })
      .map((x) => x.item);

  const built: TodoList[] = [];
  lists.sort((a, b) => {
    if (a.record.order !== b.record.order) return a.record.order - b.record.order;
    if (a.record.name !== b.record.name) return cmp(a.record.name, b.record.name);
    return cmp(a.key, b.key);
  });
  for (const entry of lists) {
    const list: TodoList = {
      id: entry.record.id,
      name: entry.record.name,
      emoji: entry.record.emoji,
      isDefault: entry.key === DEFAULT_LIST_KEY,
      items: sortedItems(entry.key),
    };
    if (entry.record.templateId !== undefined) list.templateId = entry.record.templateId;
    built.push(list);
  }
  if (!built.some((l) => l.isDefault)) {
    const fallback = structuredClone(template.lists.find((l) => l.isDefault) ?? defaultList());
    fallback.items = sortedItems(DEFAULT_LIST_KEY);
    built.unshift(fallback);
  }
  out.lists = built;
  out.activeDays = active.sort(cmp);
  out.unlockedMilestones = milestones.sort((a, b) => a - b);
  out.totalCompleted = Math.max(0, Object.values(counters.completed).reduce((s, n) => s + n, 0));
  out.focusMinutes = {};
  for (const [day, shares] of Object.entries(counters.focus)) {
    const total = Object.values(shares).reduce((s, n) => s + n, 0);
    if (total > 0) out.focusMinutes[day] = total;
  }
  const bests = Object.values(counters.best);
  out.bestStreak = bests.length ? Math.max(...bests) : 0;
  return out;
}

// MARK: Merging

interface Winner {
  device: string;
  record: SyncRecord;
}

/** Whether `a` wins over `b` when both changed the same record. */
function beats(a: Winner, b: Winner): boolean {
  if (a.record.at !== b.record.at) return a.record.at > b.record.at;
  if (isDeleted(a.record) !== isDeleted(b.record)) return !isDeleted(a.record);
  return a.device > b.device;
}

/** Newest change wins; an edit the deleting device never saw beats the deletion. */
function pick(candidates: Winner[]): Winner | undefined {
  if (!candidates.length) return undefined;
  let top = candidates[0];
  for (const c of candidates.slice(1)) if (beats(c, top)) top = c;
  if (!isDeleted(top.record)) return top;
  let rescue: Winner | undefined;
  for (const c of candidates) {
    if (isDeleted(c.record)) continue;
    if (top.record.seen !== undefined && c.record.at <= top.record.seen) continue;
    if (rescue && !beats(c, rescue)) continue;
    rescue = c;
  }
  return rescue ?? top;
}

function winners(files: SyncDeviceFile[]): Map<string, Winner> {
  const all = new Map<string, Winner[]>();
  for (const file of files) {
    for (const [key, record] of Object.entries(file.records)) {
      let list = all.get(key);
      if (!list) all.set(key, (list = []));
      list.push({ device: file.device.id, record });
    }
  }
  const out = new Map<string, Winner>();
  for (const [key, candidates] of all) {
    const w = pick(candidates);
    if (w) out.set(key, w);
  }
  return out;
}

const intValue = (v: Json | undefined): number | undefined => (typeof v === 'number' && Number.isFinite(v) ? Math.trunc(v) : undefined);

function counters(all: Map<string, Winner>): SyncCounters {
  const out: SyncCounters = { completed: {}, focus: {}, best: {} };
  for (const [key, w] of all) {
    if (!key.startsWith('count/') || isDeleted(w.record)) continue;
    const n = intValue(w.record.value);
    if (n === undefined) continue;
    const c = key.split('/');
    if (c.length === 3 && c[1] === 'completed') out.completed[c[2]] = n;
    else if (c.length === 3 && c[1] === 'best') out.best[c[2]] = n;
    else if (c.length === 4 && c[1] === 'focus') (out.focus[c[2]] ??= {})[c[3]] = n;
  }
  return out;
}

export interface MergedView {
  data: AppData;
  values: Record<string, Json>;
  times: Record<string, number>;
}

/** The merged state of some device files. */
export function view(files: SyncDeviceFile[], template: AppData): MergedView {
  const all = winners(files);
  const values: Record<string, Json> = {};
  const times: Record<string, number> = {};
  for (const [key, w] of all) {
    if (key.startsWith('count/') || isDeleted(w.record) || w.record.value === undefined) continue;
    values[key] = w.record.value;
    times[key] = w.record.at;
  }
  return { data: materialize(values, counters(all), template), values, times };
}

export function ownFile(state: SyncLocalState, deviceName: string, app: string, now: number): SyncDeviceFile {
  return { format: FORMAT, device: { id: state.deviceId, name: deviceName, app }, savedAt: rounded(now), records: state.own };
}

function bump(state: SyncLocalState, key: string, delta: number, now: number) {
  const current = intValue(state.own[key]?.value) ?? 0;
  state.own[key] = { at: now, value: current + delta };
}

function remember(data: AppData, times: Record<string, number>, state: SyncLocalState, now: number) {
  const flat = flatten(data);
  state.lastMerged = flat;
  const at: Record<string, number> = {};
  for (const key of Object.keys(flat)) at[key] = times[key] ?? now;
  state.lastMergedAt = at;
  state.lastTotals = { completed: data.totalCompleted, focus: { ...data.focusMinutes }, best: data.bestStreak };
}

// MARK: One round

/** Records this device's changes since the last round, merges every file and returns the new local data. */
export function cycle(local: AppData, state: SyncLocalState, others: SyncDeviceFile[], rawNow: number): AppData {
  const now = rounded(rawNow);
  const me = state.deviceId;
  const flat = flatten(local);

  for (const [key, value] of Object.entries(flat)) {
    if (!(key in state.lastMerged) || !jsonEqual(state.lastMerged[key], value)) state.own[key] = { at: now, value };
  }
  for (const key of Object.keys(state.lastMerged)) {
    if (!(key in flat)) {
      const record: SyncRecord = { at: now, deleted: true };
      if (state.lastMergedAt[key] !== undefined) record.seen = state.lastMergedAt[key];
      state.own[key] = record;
    }
  }

  const completedDelta = local.totalCompleted - state.lastTotals.completed;
  if (completedDelta !== 0) bump(state, `count/completed/${me}`, completedDelta, now);
  const days = new Set([...Object.keys(local.focusMinutes), ...Object.keys(state.lastTotals.focus)]);
  for (const day of days) {
    const delta = (local.focusMinutes[day] ?? 0) - (state.lastTotals.focus[day] ?? 0);
    if (delta !== 0) bump(state, `count/focus/${day}/${me}`, delta, now);
  }
  if (local.bestStreak > state.lastTotals.best) {
    const key = `count/best/${me}`;
    if (local.bestStreak > (intValue(state.own[key]?.value) ?? 0)) state.own[key] = { at: now, value: local.bestStreak };
  }

  const files = [...others.filter((f) => f.device.id !== me), ownFile(state, '', '', now)];
  const merged = view(files, local);
  remember(merged.data, merged.times, state, now);
  return merged.data;
}

// MARK: Starting out

/** Sets this device up for a repository that may already hold Orbit data. Returns the local data to sync with. */
export function connect(choice: ConnectChoice, local: AppData, state: SyncLocalState, others: SyncDeviceFile[], rawNow: number): AppData {
  const now = rounded(rawNow);
  const me = state.deviceId;
  Object.assign(state, newState(me));
  const folder = others.filter((f) => f.device.id !== me);
  const existing = view(folder, local);

  switch (choice) {
    case 'useFolderCopy': {
      const data = cloneData(existing.data);
      data.onboarded = true;
      remember(data, existing.times, state, now);
      return data;
    }
    case 'mergeBoth': {
      // Nothing is remembered, so every local record becomes this device's own and both sets are kept.
      const data = dedupingRoutines(local, existing.data);
      const focus: Record<string, number> = {};
      for (const day of new Set([...Object.keys(data.focusMinutes), ...Object.keys(existing.data.focusMinutes)])) {
        focus[day] = Math.min(data.focusMinutes[day] ?? 0, existing.data.focusMinutes[day] ?? 0);
      }
      // Counting from the smaller total keeps the larger one, as version 1 did.
      state.lastTotals = { completed: Math.min(data.totalCompleted, existing.data.totalCompleted), focus, best: 0 };
      return data;
    }
    case 'keepThisDevice': {
      const flat = flatten(local);
      for (const [key, at] of Object.entries(existing.times)) {
        if (!(key in flat)) state.own[key] = { at: now, deleted: true, seen: at };
      }
      const shares = counters(winners(folder));
      const othersCompleted = Object.entries(shares.completed).filter(([k]) => k !== me).reduce((s, [, n]) => s + n, 0);
      state.own[`count/completed/${me}`] = { at: now, value: local.totalCompleted - othersCompleted };
      for (const day of new Set([...Object.keys(local.focusMinutes), ...Object.keys(shares.focus)])) {
        const othersOnDay = Object.entries(shares.focus[day] ?? {}).filter(([k]) => k !== me).reduce((s, [, n]) => s + n, 0);
        const mine = (local.focusMinutes[day] ?? 0) - othersOnDay;
        if (mine !== 0) state.own[`count/focus/${day}/${me}`] = { at: now, value: mine };
      }
      state.lastTotals = { completed: local.totalCompleted, focus: { ...local.focusMinutes }, best: 0 };
      return local;
    }
  }
}

// MARK: Orbit 1's shared file

export interface LegacyEnvelope {
  format: number;
  updatedAt: number;
  deviceName: string;
  data: AppData;
}

/** Orbit 1 saved dates as seconds since 2001 (Swift's default). Turn them into ISO text before reading. */
const REFERENCE_DATE = Date.UTC(2001, 0, 1);
function fixLegacyDates(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(fixLegacyDates);
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) {
      out[k] = (k === 'createdAt' || k === 'doneAt' || k === 'updatedAt') && typeof v === 'number' ? isoTime(REFERENCE_DATE + v * 1000) : fixLegacyDates(v);
    }
    return out;
  }
  return value;
}

export function decodeLegacy(raw: unknown, decodeData: (v: unknown) => AppData): LegacyEnvelope {
  const o = fixLegacyDates(raw) as Record<string, unknown>;
  if (!o || typeof o.format !== 'number') throw new SyncFormatError('unreadable', 'Orbit.json');
  if (o.format > 1) throw new SyncFormatError('newerFormat', 'Orbit.json');
  const updatedAt = typeof o.updatedAt === 'string' ? parseTime(o.updatedAt) : NaN;
  return { format: o.format, updatedAt: Number.isNaN(updatedAt) ? 0 : updatedAt, deviceName: String(o.deviceName ?? 'Orbit 1'), data: decodeData(o.data) };
}

/** The old shared `Orbit.json`, read as if it were one more device that never changes. */
export function legacyFile(envelope: LegacyEnvelope): SyncDeviceFile {
  const at = rounded(envelope.updatedAt);
  const records: Record<string, SyncRecord> = {};
  for (const [key, value] of Object.entries(flatten(envelope.data))) {
    if (key.startsWith('proposal/')) continue;
    records[key] = { at, value };
  }
  if (envelope.data.totalCompleted !== 0) records[`count/completed/${LEGACY_ID}`] = { at, value: envelope.data.totalCompleted };
  for (const [day, minutes] of Object.entries(envelope.data.focusMinutes)) {
    if (minutes !== 0) records[`count/focus/${day}/${LEGACY_ID}`] = { at, value: minutes };
  }
  if (envelope.data.bestStreak > 0) records[`count/best/${LEGACY_ID}`] = { at, value: envelope.data.bestStreak };
  return { format: FORMAT, device: { id: LEGACY_ID, name: envelope.deviceName, app: 'Orbit 1' }, savedAt: at, records };
}

export { mergeV1 };

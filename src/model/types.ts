// Orbit's data, in the same shape the iPhone app keeps it (Orbit/Model/Models.swift).
// Values that go into sync records are decoded and encoded the way Swift's Codable does,
// so the same record always reads back as the same JSON on every device.
import { isGameKey } from '../game/rules';

export type TimeOfDay = 'anytime' | 'morning' | 'afternoon' | 'evening';
export const TIMES_OF_DAY: TimeOfDay[] = ['anytime', 'morning', 'afternoon', 'evening'];
export const SCHEDULED_TIMES: TimeOfDay[] = ['morning', 'afternoon', 'evening'];

export const TIME_LABEL: Record<TimeOfDay, string> = {
  anytime: 'Anytime',
  morning: 'Morning',
  afternoon: 'Afternoon',
  evening: 'Evening',
};

/** Default start time (minutes after midnight) used when a time is first switched on. */
export const DEFAULT_START: Record<TimeOfDay, number> = {
  anytime: 12 * 60,
  morning: 8 * 60,
  afternoon: 13 * 60,
  evening: 19 * 60,
};

export function timeOfDayFromMinute(minute: number): TimeOfDay {
  if (minute < 12 * 60) return 'morning';
  if (minute < 17 * 60) return 'afternoon';
  return 'evening';
}

export type Priority = 'high' | 'medium' | 'low' | 'none';
export const PRIORITIES: Priority[] = ['high', 'medium', 'none', 'low'];
export const PRIORITY_TITLE: Record<Priority, string> = { high: 'HIGH', medium: 'MEDIUM', low: 'LOW', none: 'TO-DO' };
export const PRIORITY_RANK: Record<Priority, number> = { high: 0, medium: 1, none: 2, low: 3 };

/** A colour is one of the ten pastels (0 to 9), or any other colour as 0x1000000 + its RGB value. */
export const CUSTOM_COLOR = 0x1000000;
export const customColor = (hex: string) => CUSTOM_COLOR + parseInt(hex.replace('#', ''), 16);

export type TaskStatus = 'done' | 'skipped';

export interface Subtask {
  id: string;
  title: string;
  /** How long this step gets on the timer. Left out until it's set. */
  minutes?: number;
}

export interface PlanTask {
  id: string;
  title: string;
  emoji: string;
  color: number;
  minutes: number;
  timeOfDay: TimeOfDay;
  startMinute?: number;
  /** Calendar weekdays (1 = Sunday … 7 = Saturday). Empty means a one-off task on `date`. */
  repeatDays: number[];
  date?: string;
  startDate: string;
  endDate?: string;
  excludedDates: string[];
  notes: string;
  subtasks: Subtask[];
  /** ISO 8601 with milliseconds. */
  createdAt: string;
  /** Optional extras. Left out until they're used, so tasks from an older Orbit don't look changed. */
  tags?: string[];
  /** Where a task without a start time sits among the others, on the same scale as minutes after midnight (arrange.ts). */
  order?: number;
  /** The focus timer starts by itself when the task is due. */
  autoStart?: boolean;
}

export interface TodoItem {
  id: string;
  title: string;
  emoji: string;
  priority: Priority;
  done: boolean;
  doneAt?: string;
  createdAt: string;
  /** Optional extras. Left out until they're used, so items from an older Orbit don't look changed. */
  minutes?: number;
  notes?: string;
  subtasks?: Subtask[];
  tags?: string[];
}

export interface TodoList {
  id: string;
  name: string;
  emoji: string;
  templateId?: string;
  isDefault: boolean;
  items: TodoItem[];
}

export interface MoodEntry {
  mood: number;
  wentWell: string;
  tomorrow: string;
  updatedAt: string;
}

export const MOOD_EMOJIS = ['🌪️', '🥱', '😐', '🙂', '🤩'];
export const MOOD_LABELS = ['Overwhelmed', 'Drained', 'Okay', 'Good', 'Great'];

export type ReminderStyle = 'toast' | 'windows';

/** Settings that stay on this device (never synced). */
export interface AppSettings {
  notifications: boolean;
  leadMinutes: number;
  gentleStreaks: boolean;
  haptics: boolean;
  showCompleted: boolean;
  /** Fold repeating tasks into morning, afternoon and night routines. */
  groupRoutines: boolean;
  /** The routines left open, like "morning,week" (routines.ts). */
  openRoutines: string;
  /** The day on which "Not now" was pressed on the leftovers card (leftovers.ts). */
  leftoversLater: string;
  // Windows only
  reminderStyle: ReminderStyle;
  eveningCheckIn: boolean;
  closeToTray: boolean;
  launchAtLogin: boolean;
  quickAddShortcut: string;
  noise: 'off' | 'brown' | 'pink' | 'white';
  /** Whether Windows tells you when a focus session is over. */
  focusAlarm: boolean;
  theme: 'dark' | 'light' | 'auto';
  font: 'orbit' | 'lexend' | 'dyslexic';
  /** Played when something is finished. */
  doneSound: 'off' | 'chime' | 'pop' | 'sparkle';
  appIcon: string;
  /** Whether Gemini may guess points for new tasks, which sends it their names. Empty until someone has said. */
  geminiPoints: '' | 'yes' | 'no';
}

export const DEFAULT_SETTINGS: AppSettings = {
  notifications: true,
  leadMinutes: 10,
  gentleStreaks: true,
  haptics: true,
  showCompleted: true,
  groupRoutines: true,
  openRoutines: '',
  leftoversLater: '',
  reminderStyle: 'toast',
  eveningCheckIn: true,
  closeToTray: true,
  launchAtLogin: false,
  quickAddShortcut: 'CommandOrControl+Alt+Space',
  noise: 'off',
  focusAlarm: true,
  theme: 'dark',
  font: 'orbit',
  doneSound: 'chime',
  appIcon: 'full-orbit',
  geminiPoints: '',
};

export interface AppData {
  userName: string;
  onboarded: boolean;
  tasks: PlanTask[];
  /** dateKey -> taskId -> status */
  status: Record<string, Record<string, TaskStatus>>;
  /** "dateKey|taskId" -> completed subtask ids */
  subtaskDone: Record<string, string[]>;
  lists: TodoList[];
  moods: Record<string, MoodEntry>;
  activeDays: string[];
  totalCompleted: number;
  bestStreak: number;
  unlockedMilestones: number[];
  focusMinutes: Record<string, number>;
  dismissedTips: string[];
  settings: AppSettings;
  /** What happened to each of Claude's suggestions: "<proposal id>/<task id>" -> added | dismissed. */
  proposals: Record<string, 'added' | 'dismissed'>;
  /** The game's records by their sync key, like "earn/<day>|<task>": points, goals, probes (docs/game.md, game/rules.ts). */
  game: Record<string, unknown>;
}

export interface Milestone {
  days: number;
  name: string;
  palette: number;
}

export const MILESTONES: Milestone[] = [
  { days: 1, name: 'Spark', palette: 0 },
  { days: 3, name: 'Ember', palette: 1 },
  { days: 7, name: 'Moonrise', palette: 2 },
  { days: 14, name: 'Comet', palette: 3 },
  { days: 30, name: 'Nebula', palette: 4 },
  { days: 60, name: 'Aurora', palette: 5 },
  { days: 100, name: 'Supernova', palette: 6 },
  { days: 365, name: 'Full Orbit', palette: 7 },
];

/** The furthest milestone reached so far. It stays when a streak ends, as the unlocked icons do. */
export function reachedMilestone(unlocked: number[], streak: number): Milestone | undefined {
  return MILESTONES.filter((m) => unlocked.includes(m.days) || streak >= m.days).pop();
}

export const COMPLETION_GOALS = [1, 10, 25, 50, 100, 250, 500, 1000, 2500, 5000, 10000];

export function nextMilestone(streak: number): Milestone | undefined {
  return MILESTONES.find((m) => m.days > streak);
}

export function nextCompletionGoal(count: number): number {
  return COMPLETION_GOALS.find((g) => g > count) ?? count + 1000;
}

// MARK: - Ids and times

export function newId(): string {
  return crypto.randomUUID().toUpperCase();
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** A UUID the way Swift prints it (upper case), or undefined if it isn't one. */
export function uuid(value: unknown): string | undefined {
  return typeof value === 'string' && UUID_RE.test(value) ? value.toUpperCase() : undefined;
}

/** ISO 8601 in UTC with milliseconds, like 2026-12-16T09:02:11.481Z. */
export function isoNow(): string {
  return new Date().toISOString();
}

/** Reads an ISO 8601 time (with or without milliseconds) and writes it back with milliseconds. */
export function normalizeTime(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?(Z|[+-]\d{2}:?\d{2})$/.test(value)) return undefined;
  const ms = Date.parse(value);
  return Number.isNaN(ms) ? undefined : new Date(Math.floor(ms)).toISOString();
}

export function timeMs(value: string | undefined): number {
  if (!value) return 0;
  const ms = Date.parse(value);
  return Number.isNaN(ms) ? 0 : ms;
}

// MARK: - Decoding (mirrors the Swift decoders, defaults included)

const isInt = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const int = (v: unknown): number | undefined => (isInt(v) ? Math.trunc(v) : undefined);
const str = (v: unknown): string | undefined => (typeof v === 'string' ? v : undefined);
const bool = (v: unknown): boolean | undefined => (typeof v === 'boolean' ? v : undefined);
const obj = (v: unknown): Record<string, unknown> | undefined =>
  v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : undefined;

/** Thrown when a value has a field of the wrong type, like Swift's DecodingError. */
class Bad extends Error {}

function opt<T>(o: Record<string, unknown>, key: string, read: (v: unknown) => T | undefined): T | undefined {
  if (!(key in o) || o[key] === null) return undefined;
  const value = read(o[key]);
  if (value === undefined) throw new Bad(key);
  return value;
}

function req<T>(o: Record<string, unknown>, key: string, read: (v: unknown) => T | undefined): T {
  const value = opt(o, key, read);
  if (value === undefined) throw new Bad(key);
  return value;
}

function arr<T>(read: (v: unknown) => T | undefined): (v: unknown) => T[] | undefined {
  return (v) => {
    if (!Array.isArray(v)) return undefined;
    const out: T[] = [];
    for (const item of v) {
      const value = read(item);
      if (value === undefined) return undefined;
      out.push(value);
    }
    return out;
  };
}

const timeOfDay = (v: unknown): TimeOfDay | undefined =>
  typeof v === 'string' && (TIMES_OF_DAY as string[]).includes(v) ? (v as TimeOfDay) : undefined;
const priority = (v: unknown): Priority | undefined =>
  typeof v === 'string' && ['high', 'medium', 'low', 'none'].includes(v) ? (v as Priority) : undefined;

function subtask(v: unknown): Subtask | undefined {
  const o = obj(v);
  if (!o) return undefined;
  const id = uuid(o.id);
  const title = str(o.title);
  if (!id || title === undefined) return undefined;
  const minutes = int(o.minutes);
  return minutes !== undefined && minutes > 0 ? { id, title, minutes } : { id, title };
}

const encodeStep = (s: Subtask) => (s.minutes ? { id: s.id, title: s.title, minutes: Math.trunc(s.minutes) } : { id: s.id, title: s.title });

/** Tags as they're kept: trimmed, without "#", each one once. */
export function cleanTags(tags: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of tags) {
    const tag = raw.trim().replace(/^#+/, '').replace(/\s+/g, ' ').trim().slice(0, 30);
    if (!tag || seen.has(tag.toLowerCase())) continue;
    seen.add(tag.toLowerCase());
    out.push(tag);
  }
  return out;
}

export function decodeTask(v: unknown, today: string): PlanTask | undefined {
  const o = obj(v);
  if (!o) return undefined;
  try {
    const task: PlanTask = {
      id: opt(o, 'id', uuid) ?? newId(),
      title: opt(o, 'title', str) ?? 'Task',
      emoji: opt(o, 'emoji', str) ?? '✨',
      color: opt(o, 'color', int) ?? 0,
      minutes: opt(o, 'minutes', int) ?? 15,
      timeOfDay: opt(o, 'timeOfDay', timeOfDay) ?? 'anytime',
      repeatDays: opt(o, 'repeatDays', arr(int)) ?? [],
      startDate: opt(o, 'startDate', str) ?? today,
      excludedDates: opt(o, 'excludedDates', arr(str)) ?? [],
      notes: opt(o, 'notes', str) ?? '',
      subtasks: opt(o, 'subtasks', arr(subtask)) ?? [],
      createdAt: opt(o, 'createdAt', normalizeTime) ?? isoNow(),
    };
    const startMinute = opt(o, 'startMinute', int);
    if (startMinute !== undefined) task.startMinute = startMinute;
    const date = opt(o, 'date', str);
    if (date !== undefined) task.date = date;
    const endDate = opt(o, 'endDate', str);
    if (endDate !== undefined) task.endDate = endDate;
    const tags = opt(o, 'tags', arr(str));
    if (tags?.length) task.tags = tags;
    const order = opt(o, 'order', (n) => (isInt(n) ? n : undefined));
    if (order !== undefined) task.order = order;
    if (opt(o, 'autoStart', bool)) task.autoStart = true;
    return task;
  } catch {
    return undefined;
  }
}

export function encodeTask(t: PlanTask): Record<string, unknown> {
  const out: Record<string, unknown> = {
    id: t.id,
    title: t.title,
    emoji: t.emoji,
    color: Math.trunc(t.color),
    minutes: Math.trunc(t.minutes),
    timeOfDay: t.timeOfDay,
    repeatDays: t.repeatDays.map((d) => Math.trunc(d)),
    startDate: t.startDate,
    excludedDates: [...t.excludedDates],
    notes: t.notes,
    subtasks: t.subtasks.map(encodeStep),
    createdAt: t.createdAt,
  };
  if (t.startMinute !== undefined) out.startMinute = Math.trunc(t.startMinute);
  if (t.date !== undefined) out.date = t.date;
  if (t.endDate !== undefined) out.endDate = t.endDate;
  if (t.tags?.length) out.tags = [...t.tags];
  if (t.order !== undefined) out.order = t.order;
  if (t.autoStart) out.autoStart = true;
  return out;
}

export function decodeItem(v: unknown): TodoItem | undefined {
  const o = obj(v);
  if (!o) return undefined;
  try {
    const item: TodoItem = {
      id: opt(o, 'id', uuid) ?? newId(),
      title: opt(o, 'title', str) ?? '',
      emoji: opt(o, 'emoji', str) ?? '✨',
      priority: opt(o, 'priority', priority) ?? 'none',
      done: opt(o, 'done', bool) ?? false,
      createdAt: opt(o, 'createdAt', normalizeTime) ?? isoNow(),
    };
    const doneAt = opt(o, 'doneAt', normalizeTime);
    if (doneAt !== undefined) item.doneAt = doneAt;
    const minutes = opt(o, 'minutes', int);
    if (minutes !== undefined) item.minutes = minutes;
    const notes = opt(o, 'notes', str);
    if (notes !== undefined) item.notes = notes;
    const subtasks = opt(o, 'subtasks', arr(subtask));
    if (subtasks !== undefined) item.subtasks = subtasks;
    const tags = opt(o, 'tags', arr(str));
    if (tags?.length) item.tags = tags;
    return item;
  } catch {
    return undefined;
  }
}

export function encodeItem(i: TodoItem): Record<string, unknown> {
  const out: Record<string, unknown> = {
    id: i.id,
    title: i.title,
    emoji: i.emoji,
    priority: i.priority,
    done: i.done,
    createdAt: i.createdAt,
  };
  if (i.doneAt !== undefined) out.doneAt = i.doneAt;
  if (i.minutes !== undefined) out.minutes = Math.trunc(i.minutes);
  if (i.notes !== undefined) out.notes = i.notes;
  if (i.subtasks !== undefined) out.subtasks = i.subtasks.map(encodeStep);
  if (i.tags?.length) out.tags = [...i.tags];
  return out;
}

/** A list without its items, as sync keeps it. All fields but templateId are required. */
export interface ListRecord {
  id: string;
  name: string;
  emoji: string;
  templateId?: string;
  isDefault: boolean;
  order: number;
}

export function decodeListRecord(v: unknown): ListRecord | undefined {
  const o = obj(v);
  if (!o) return undefined;
  try {
    const record: ListRecord = {
      id: req(o, 'id', uuid),
      name: req(o, 'name', str),
      emoji: req(o, 'emoji', str),
      isDefault: req(o, 'isDefault', bool),
      order: req(o, 'order', int),
    };
    const templateId = opt(o, 'templateId', str);
    if (templateId !== undefined) record.templateId = templateId;
    return record;
  } catch {
    return undefined;
  }
}

export function encodeListRecord(r: ListRecord): Record<string, unknown> {
  const out: Record<string, unknown> = { id: r.id, name: r.name, emoji: r.emoji, isDefault: r.isDefault, order: r.order };
  if (r.templateId !== undefined) out.templateId = r.templateId;
  return out;
}

export function decodeMood(v: unknown): MoodEntry | undefined {
  const o = obj(v);
  if (!o) return undefined;
  try {
    return {
      mood: req(o, 'mood', int),
      wentWell: req(o, 'wentWell', str),
      tomorrow: req(o, 'tomorrow', str),
      updatedAt: req(o, 'updatedAt', normalizeTime),
    };
  } catch {
    return undefined;
  }
}

export function encodeMood(m: MoodEntry): Record<string, unknown> {
  return { mood: Math.trunc(m.mood), wentWell: m.wentWell, tomorrow: m.tomorrow, updatedAt: m.updatedAt };
}

// MARK: - App data

export function defaultList(): TodoList {
  return { id: newId(), name: 'To-do', emoji: '✅', isDefault: true, items: [] };
}

export function emptyData(): AppData {
  return {
    userName: '',
    onboarded: false,
    tasks: [],
    status: {},
    subtaskDone: {},
    lists: [defaultList()],
    moods: {},
    activeDays: [],
    totalCompleted: 0,
    bestStreak: 0,
    unlockedMilestones: [],
    focusMinutes: {},
    dismissedTips: [],
    settings: { ...DEFAULT_SETTINGS },
    proposals: {},
    game: {},
  };
}

/** Reads the local data file. Anything missing or broken falls back to its default. */
export function decodeAppData(v: unknown, today: string): AppData {
  const o = obj(v) ?? {};
  const data = emptyData();
  data.userName = str(o.userName) ?? '';
  data.onboarded = bool(o.onboarded) ?? false;
  data.tasks = Array.isArray(o.tasks) ? o.tasks.map((t) => decodeTask(t, today)).filter((t): t is PlanTask => !!t) : [];
  const status = obj(o.status) ?? {};
  for (const [day, entries] of Object.entries(status)) {
    const e = obj(entries) ?? {};
    for (const [id, s] of Object.entries(e)) {
      if (s === 'done' || s === 'skipped') (data.status[day] ??= {})[id] = s;
    }
  }
  for (const [key, ids] of Object.entries(obj(o.subtaskDone) ?? {})) {
    const list = arr(str)(ids);
    if (list && list.length) data.subtaskDone[key] = list;
  }
  if (Array.isArray(o.lists) && o.lists.length) {
    const lists: TodoList[] = [];
    for (const raw of o.lists) {
      const l = obj(raw);
      if (!l) continue;
      lists.push({
        id: uuid(l.id) ?? newId(),
        name: str(l.name) ?? 'List',
        emoji: str(l.emoji) ?? '📝',
        ...(str(l.templateId) !== undefined ? { templateId: str(l.templateId) } : {}),
        isDefault: bool(l.isDefault) ?? false,
        items: Array.isArray(l.items) ? l.items.map(decodeItem).filter((i): i is TodoItem => !!i) : [],
      });
    }
    if (lists.length) data.lists = lists;
  }
  for (const [day, m] of Object.entries(obj(o.moods) ?? {})) {
    const mood = decodeMood(m);
    if (mood) data.moods[day] = mood;
  }
  data.activeDays = arr(str)(o.activeDays) ?? [];
  data.totalCompleted = int(o.totalCompleted) ?? 0;
  data.bestStreak = int(o.bestStreak) ?? 0;
  data.unlockedMilestones = arr(int)(o.unlockedMilestones) ?? [];
  for (const [day, n] of Object.entries(obj(o.focusMinutes) ?? {})) {
    const minutes = int(n);
    if (minutes !== undefined) data.focusMinutes[day] = minutes;
  }
  data.dismissedTips = arr(str)(o.dismissedTips) ?? [];
  const settings = obj(o.settings) ?? {};
  data.settings = { ...DEFAULT_SETTINGS };
  for (const key of Object.keys(DEFAULT_SETTINGS) as (keyof AppSettings)[]) {
    if (typeof settings[key] === typeof DEFAULT_SETTINGS[key]) (data.settings as unknown as Record<string, unknown>)[key] = settings[key];
  }
  for (const [key, value] of Object.entries(obj(o.proposals) ?? {})) {
    if (value === 'added' || value === 'dismissed') data.proposals[key] = value;
  }
  for (const [key, value] of Object.entries(obj(o.game) ?? {})) if (isGameKey(key) && value !== null && value !== undefined) data.game[key] = value;
  return data;
}

export function cloneData(d: AppData): AppData {
  return structuredClone(d);
}

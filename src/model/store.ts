// Single source of truth, kept in the main window. Mirrors AppStore in the iPhone app (Orbit/Model/Store.swift)
// so a tick, a skip or a streak means the same thing on both.
import { readFile, writeFile } from '../bridge';
import { guessEmoji, guessMinutes, LIST_TEMPLATES, type CatalogItem } from './catalog';
import { changesTime, placed, taskOrder, type Spot } from './arrange';
import { carriedTo, leftovers, type Leftover } from './leftovers';
import { addDays, dateFromKey, dayKey, isToday, minuteOfDay, weekday } from './day';
import { currentStreak } from './streaks';
import {
  cloneData, decodeAppData, emptyData, isoNow, MILESTONES, newId, PRIORITY_RANK, type AppData, type AppSettings, type Milestone,
  type MoodEntry, type PlanTask, type Priority, type TaskStatus, type TimeOfDay, type TodoItem,
} from './types';

export const DATA_FILE = 'orbit-data.json';

export function occurs(task: PlanTask, key: string, wd: number): boolean {
  if (task.excludedDates.includes(key)) return false;
  if (!task.repeatDays.length) return task.date === key;
  if (key < task.startDate) return false;
  if (task.endDate && key > task.endDate) return false;
  return task.repeatDays.includes(wd);
}

export { taskOrder };

type Listener = () => void;

export class AppStore {
  data: AppData = emptyData();
  /** Counts local edits; sync uses it to tell its own updates from the user's. */
  changeCount = 0;
  version = 0;
  pendingTrophy: Milestone | null = null;
  /** The task that was just finished, for the check-off animation. */
  justDone: { id: string; key: string; at: number } | null = null;
  onLocalChange?: () => void;
  /** Called when a task or a list item is finished. */
  onDone?: () => void;
  private listeners = new Set<Listener>();
  private saveTimer: ReturnType<typeof setTimeout> | undefined;
  private loaded = false;

  async load(): Promise<void> {
    const raw = await readFile(DATA_FILE).catch(() => null);
    if (raw) {
      try {
        this.data = decodeAppData(JSON.parse(raw), dayKey(new Date()));
      } catch {
        this.data = emptyData();
      }
    }
    this.loaded = true;
    this.notify();
  }

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private notify() {
    this.version++;
    for (const l of this.listeners) l();
  }

  private scheduleSave() {
    if (!this.loaded) return;
    clearTimeout(this.saveTimer);
    this.saveTimer = setTimeout(() => void this.saveNow(), 400);
  }

  async saveNow(): Promise<void> {
    clearTimeout(this.saveTimer);
    if (!this.loaded) return;
    await writeFile(DATA_FILE, JSON.stringify(this.data)).catch((e) => console.error('save failed', e));
  }

  private mutate(change: (d: AppData) => void) {
    change(this.data);
    this.changeCount++;
    this.scheduleSave();
    this.notify();
    this.onLocalChange?.();
  }

  /** Replaces the data with a copy merged from the sync repository. */
  applySynced(next: AppData) {
    this.data = next;
    this.scheduleSave();
    this.notify();
  }

  /** Child windows show the main window's data but never save it; they send commands instead. */
  mirror(next: AppData) {
    this.data = next;
    this.notify();
  }

  /** For the preview and tests. */
  replace(next: AppData) {
    this.data = next;
    this.loaded = true;
    this.notify();
  }

  // MARK: Derived values

  get settings(): AppSettings {
    return this.data.settings;
  }

  get streak(): number {
    return currentStreak(new Set(this.data.activeDays), new Date(), this.data.settings.gentleStreaks);
  }

  task(id: string): PlanTask | undefined {
    return this.data.tasks.find((t) => t.id === id);
  }

  tasksOn(date: Date): PlanTask[] {
    const key = dayKey(date);
    const wd = weekday(date);
    return this.data.tasks.filter((t) => occurs(t, key, wd)).sort(taskOrder);
  }

  tasksIn(date: Date, tod: TimeOfDay): PlanTask[] {
    return this.tasksOn(date).filter((t) => t.timeOfDay === tod).sort(taskOrder);
  }

  statusOf(task: PlanTask, key: string): TaskStatus | undefined {
    return this.data.status[key]?.[task.id];
  }

  dayProgress(date: Date): { done: number; skipped: number; total: number } {
    const all = this.tasksOn(date);
    const map = this.data.status[dayKey(date)] ?? {};
    let done = 0;
    let skipped = 0;
    for (const t of all) {
      if (map[t.id] === 'done') done++;
      else if (map[t.id] === 'skipped') skipped++;
    }
    return { done, skipped, total: all.length };
  }

  /** The first unfinished timed task of today that is happening now or next. */
  upNextId(date: Date): string | undefined {
    if (!isToday(date)) return undefined;
    const now = minuteOfDay(new Date());
    const key = dayKey(date);
    return this.tasksOn(date)
      .filter((t) => t.startMinute !== undefined && !this.statusOf(t, key))
      .sort(taskOrder)
      .find((t) => (t.startMinute ?? 0) + t.minutes >= now)?.id;
  }

  completedOn(date: Date): number {
    const key = dayKey(date);
    const taskDone = Object.values(this.data.status[key] ?? {}).filter((s) => s === 'done').length;
    let todoDone = 0;
    for (const list of this.data.lists) for (const item of list.items) if (item.done && item.doneAt && dayKey(new Date(item.doneAt)) === key) todoDone++;
    return taskDone + todoDone;
  }

  get defaultList() {
    return this.data.lists.find((l) => l.isDefault) ?? this.data.lists[0];
  }

  // MARK: Task status

  /** Returns true when the task became done (so the caller can celebrate). */
  toggleDone(task: PlanTask, key: string): boolean {
    const current = this.data.status[key]?.[task.id];
    const becomesDone = current !== 'done';
    this.mutate((d) => {
      const map = { ...(d.status[key] ?? {}) };
      if (becomesDone) {
        map[task.id] = 'done';
        d.totalCompleted += 1;
      } else {
        delete map[task.id];
        d.totalCompleted = Math.max(0, d.totalCompleted - 1);
      }
      if (Object.keys(map).length) d.status[key] = map;
      else delete d.status[key];
    });
    if (becomesDone) {
      this.justDone = { id: task.id, key, at: Date.now() };
      this.onDone?.();
      this.registerActivity(dateFromKey(key));
    }
    return becomesDone;
  }

  toggleSkip(task: PlanTask, key: string) {
    const current = this.data.status[key]?.[task.id];
    this.mutate((d) => {
      const map = { ...(d.status[key] ?? {}) };
      if (current === 'skipped') {
        delete map[task.id];
      } else {
        if (current === 'done') d.totalCompleted = Math.max(0, d.totalCompleted - 1);
        map[task.id] = 'skipped';
      }
      if (Object.keys(map).length) d.status[key] = map;
      else delete d.status[key];
    });
  }

  isSubtaskDone(subId: string, task: PlanTask, key: string): boolean {
    return this.data.subtaskDone[key + '|' + task.id]?.includes(subId) ?? false;
  }

  toggleSubtask(subId: string, task: PlanTask, key: string) {
    const k = key + '|' + task.id;
    this.mutate((d) => {
      const done = [...(d.subtaskDone[k] ?? [])];
      const i = done.indexOf(subId);
      if (i >= 0) done.splice(i, 1);
      else done.push(subId);
      if (done.length) d.subtaskDone[k] = done;
      else delete d.subtaskDone[k];
    });
  }

  // MARK: Task CRUD

  addTask(task: PlanTask) {
    this.mutate((d) => d.tasks.push(task));
  }

  addTasks(tasks: PlanTask[]) {
    if (!tasks.length) return;
    this.mutate((d) => d.tasks.push(...tasks));
  }

  updateTask(task: PlanTask) {
    this.mutate((d) => {
      const i = d.tasks.findIndex((t) => t.id === task.id);
      if (i >= 0) d.tasks[i] = task;
    });
  }

  /** Removes a task. For a repeating task with `onlyOnKey`, only that day is removed. */
  deleteTask(task: PlanTask, onlyOnKey?: string) {
    this.mutate((d) => {
      const i = d.tasks.findIndex((t) => t.id === task.id);
      if (i < 0) return;
      if (onlyOnKey && d.tasks[i].repeatDays.length) d.tasks[i] = { ...d.tasks[i], excludedDates: [...d.tasks[i].excludedDates, onlyOnKey] };
      else d.tasks.splice(i, 1);
    });
  }

  /** Moves this day's occurrence to the next day, without guilt. */
  moveToTomorrow(task: PlanTask, fromKey: string) {
    this.moveTask(task, fromKey, dayKey(addDays(dateFromKey(fromKey), 1)));
  }

  /** Moves a task to another day. For a repeating task only this day's one moves; the routine stays. */
  moveTask(task: PlanTask, fromKey: string, toKey: string) {
    if (fromKey === toKey) return;
    if (task.repeatDays.length) {
      const copy: PlanTask = { ...structuredClone(task), id: newId(), repeatDays: [], date: toKey, startDate: toKey, excludedDates: [], createdAt: isoNow() };
      delete copy.endDate;
      this.mutate((d) => {
        const i = d.tasks.findIndex((t) => t.id === task.id);
        if (i >= 0) d.tasks[i] = { ...d.tasks[i], excludedDates: [...d.tasks[i].excludedDates, fromKey] };
        d.tasks.push(copy);
      });
    } else {
      this.mutate((d) => {
        const i = d.tasks.findIndex((t) => t.id === task.id);
        if (i >= 0) d.tasks[i] = { ...d.tasks[i], date: toKey };
      });
    }
  }

  /** Puts a dragged task in its new place, on another day too if `to` says so. A routine can change for good, or only on this day. */
  place(task: PlanTask, key: string, spot: Spot, { to = key, onlyThis = false } = {}) {
    const repeats = task.repeatDays.length > 0;
    if (!repeats) return this.updateTask({ ...placed(task, spot), date: to });
    if (to === key && (!onlyThis || !changesTime(task, spot))) return this.updateTask(placed(task, spot));
    const copy: PlanTask = { ...placed(structuredClone(task), spot), id: newId(), repeatDays: [], date: to, startDate: to, excludedDates: [], createdAt: isoNow() };
    delete copy.endDate;
    const status = this.data.status[key]?.[task.id];
    const steps = this.data.subtaskDone[`${key}|${task.id}`];
    this.mutate((d) => {
      const i = d.tasks.findIndex((t) => t.id === task.id);
      if (i >= 0) d.tasks[i] = { ...d.tasks[i], excludedDates: [...d.tasks[i].excludedDates, key] };
      d.tasks.push(copy);
      if (status) {
        delete d.status[key][task.id];
        if (!Object.keys(d.status[key]).length) delete d.status[key];
        (d.status[to] ??= {})[copy.id] = status;
      }
      if (steps) {
        delete d.subtaskDone[`${key}|${task.id}`];
        d.subtaskDone[`${to}|${copy.id}`] = steps;
      }
    });
  }

  // MARK: Leftovers

  get leftovers(): Leftover[] {
    return leftovers(this.data);
  }

  /** Moves unfinished tasks from earlier days to `day`. */
  carryOver(items: Leftover[], day: string) {
    if (!items.length) return;
    const ids = new Set(items.map((l) => l.task.id));
    this.mutate((d) => (d.tasks = d.tasks.map((t) => (ids.has(t.id) ? carriedTo(t, day) : t))));
  }

  /** Every tag in use, the most used first. */
  get tags(): string[] {
    const count = new Map<string, { name: string; n: number }>();
    const add = (tags?: string[]) => {
      for (const tag of tags ?? []) {
        const seen = count.get(tag.toLowerCase());
        if (seen) seen.n++;
        else count.set(tag.toLowerCase(), { name: tag, n: 1 });
      }
    };
    for (const t of this.data.tasks) add(t.tags);
    for (const l of this.data.lists) for (const i of l.items) add(i.tags);
    return [...count.values()].sort((a, b) => b.n - a.n || a.name.localeCompare(b.name)).map((x) => x.name);
  }

  /** Takes a task off this day and puts it on a list, with its length, steps and notes. A routine only leaves this day. */
  moveToList(task: PlanTask, fromKey: string, listId: string) {
    if (!this.data.lists.some((l) => l.id === listId)) return;
    const item: TodoItem = { id: newId(), title: task.title, emoji: task.emoji, priority: 'none', done: false, createdAt: isoNow(), minutes: task.minutes };
    if (task.notes) item.notes = task.notes;
    if (task.subtasks.length) item.subtasks = structuredClone(task.subtasks);
    if (task.tags?.length) item.tags = [...task.tags];
    this.putItem(item, listId);
    this.deleteTask(task, task.repeatDays.length ? fromKey : undefined);
  }

  // MARK: Lists

  addList(name: string, emoji: string, templateId?: string): string {
    const list = { id: newId(), name, emoji, isDefault: false, items: [] as TodoItem[], ...(templateId ? { templateId } : {}) };
    this.mutate((d) => d.lists.push(list));
    return list.id;
  }

  renameList(id: string, name: string) {
    const clean = name.trim();
    if (!clean) return;
    this.mutate((d) => {
      const l = d.lists.find((x) => x.id === id);
      if (l) l.name = clean;
    });
  }

  setListEmoji(id: string, emoji: string) {
    this.mutate((d) => {
      const l = d.lists.find((x) => x.id === id);
      if (l) l.emoji = emoji;
    });
  }

  deleteList(id: string) {
    this.mutate((d) => {
      d.lists = d.lists.filter((l) => l.id !== id || l.isDefault);
    });
  }

  addItem(title: string, priority: Priority, listId: string, emoji?: string) {
    const clean = title.trim();
    if (!clean) return;
    const item: TodoItem = { id: newId(), title: clean, emoji: emoji ?? guessEmoji(clean, '📝'), priority, done: false, createdAt: isoNow() };
    this.putItem(item, listId);
  }

  putItem(item: TodoItem, listId: string) {
    this.mutate((d) => d.lists.find((l) => l.id === listId)?.items.push(item));
  }

  /** Saves an edited item, on another list if that's where it goes now. */
  saveItem(item: TodoItem, fromList: string, toList: string) {
    this.mutate((d) => {
      const from = d.lists.find((l) => l.id === fromList);
      const to = d.lists.find((l) => l.id === toList);
      if (!from || !to) return;
      const i = from.items.findIndex((x) => x.id === item.id);
      if (from === to && i >= 0) from.items[i] = item;
      else {
        if (i >= 0) from.items.splice(i, 1);
        to.items.push(item);
      }
    });
  }

  private updateItem(itemId: string, listId: string, change: (i: TodoItem) => void) {
    this.mutate((d) => {
      const item = d.lists.find((l) => l.id === listId)?.items.find((i) => i.id === itemId);
      if (item) change(item);
    });
  }

  toggleItem(itemId: string, listId: string): boolean {
    let becameDone = false;
    this.mutate((d) => {
      const item = d.lists.find((l) => l.id === listId)?.items.find((i) => i.id === itemId);
      if (!item) return;
      item.done = !item.done;
      if (item.done) item.doneAt = isoNow();
      else delete item.doneAt;
      becameDone = item.done;
      d.totalCompleted = Math.max(0, d.totalCompleted + (becameDone ? 1 : -1));
    });
    if (becameDone) this.onDone?.();
    if (becameDone) this.registerActivity(new Date());
    return becameDone;
  }

  setPriority(priority: Priority, itemId: string, listId: string) {
    this.updateItem(itemId, listId, (i) => (i.priority = priority));
  }

  deleteItem(itemId: string, listId: string) {
    this.mutate((d) => {
      const l = d.lists.find((x) => x.id === listId);
      if (l) l.items = l.items.filter((i) => i.id !== itemId);
    });
  }

  clearCompleted(listId: string) {
    this.mutate((d) => {
      const l = d.lists.find((x) => x.id === listId);
      if (l) l.items = l.items.filter((i) => !i.done);
    });
  }

  /** Puts a to-do onto today's plan (Anytime). */
  scheduleToday(item: TodoItem) {
    const today = dayKey(new Date());
    this.addTask({
      id: newId(), title: item.title, emoji: item.emoji, color: Math.floor(Math.random() * 10), minutes: item.minutes ?? guessMinutes(item.title),
      timeOfDay: 'anytime', repeatDays: [], date: today, startDate: today, excludedDates: [], notes: item.notes ?? '', subtasks: structuredClone(item.subtasks ?? []), createdAt: isoNow(),
      ...(item.tags?.length ? { tags: [...item.tags] } : {}),
    });
  }

  sortedItems(listId: string): TodoItem[] {
    const list = this.data.lists.find((l) => l.id === listId);
    return list ? [...list.items].sort((a, b) => PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority]) : [];
  }

  // MARK: Mood

  mood(key: string): MoodEntry | undefined {
    return this.data.moods[key];
  }

  setMood(entry: MoodEntry, key: string) {
    this.mutate((d) => (d.moods[key] = entry));
    this.registerActivity(dateFromKey(key));
  }

  // MARK: Focus

  addFocus(minutes: number, date = new Date()) {
    if (minutes <= 0) return;
    const key = dayKey(date);
    this.mutate((d) => (d.focusMinutes[key] = (d.focusMinutes[key] ?? 0) + minutes));
    this.registerActivity(date);
  }

  focusMinutes(key: string): number {
    return this.data.focusMinutes[key] ?? 0;
  }

  // MARK: Streaks & milestones

  registerActivity(date: Date) {
    if (date.getTime() > Date.now() && !isToday(date)) return;
    const key = dayKey(date);
    if (!this.data.activeDays.includes(key)) this.mutate((d) => d.activeDays.push(key));
    this.checkMilestones();
  }

  checkMilestones() {
    const streak = this.streak;
    let newly: Milestone | null = null;
    const missing = MILESTONES.some((m) => streak >= m.days && !this.data.unlockedMilestones.includes(m.days));
    if (streak > this.data.bestStreak || missing) {
      this.mutate((d) => {
        d.bestStreak = Math.max(d.bestStreak, streak);
        for (const m of MILESTONES) {
          if (streak >= m.days && !d.unlockedMilestones.includes(m.days)) {
            d.unlockedMilestones.push(m.days);
            newly = m;
          }
        }
      });
    }
    if (newly) {
      this.pendingTrophy = newly;
      this.notify();
    }
  }

  dismissTrophy() {
    this.pendingTrophy = null;
    this.notify();
  }

  // MARK: Onboarding & settings

  completeOnboarding(name: string, routine: CatalogItem[], listTemplateIds: string[], notifications?: boolean) {
    const today = dayKey(new Date());
    this.mutate((d) => {
      d.userName = name.trim();
      for (const item of routine) {
        if (d.tasks.some((t) => t.repeatDays.length && t.title === item.title && t.timeOfDay === item.tod)) continue;
        d.tasks.push({
          id: newId(), title: item.title, emoji: item.emoji, color: item.color, minutes: item.minutes, timeOfDay: item.tod, startMinute: item.start,
          repeatDays: [1, 2, 3, 4, 5, 6, 7], startDate: today, excludedDates: [], notes: '', subtasks: [], createdAt: isoNow(),
        });
      }
      for (const t of LIST_TEMPLATES) {
        if (!listTemplateIds.includes(t.id) || d.lists.some((l) => l.templateId === t.id)) continue;
        d.lists.push({ id: newId(), name: t.name, emoji: t.emoji, templateId: t.id, isDefault: false, items: [] });
      }
      if (notifications !== undefined) d.settings = { ...d.settings, notifications };
      d.onboarded = true;
    });
    this.registerActivity(new Date());
    void this.saveNow();
  }

  /** Hides a tip card for good on this PC. */
  dismissTip(id: string) {
    if (this.data.dismissedTips.includes(id)) return;
    this.mutate((d) => d.dismissedTips.push(id));
  }

  /** Erases every task, list and streak on this PC. Turn sync off first, or this would be synced too. */
  async resetEverything() {
    const settings = { ...this.data.settings };
    this.data = { ...emptyData(), settings };
    this.pendingTrophy = null;
    this.changeCount++;
    this.notify();
    await this.saveNow();
  }

  setName(name: string) {
    this.mutate((d) => (d.userName = name.trim()));
  }

  updateSettings(change: Partial<AppSettings>) {
    this.mutate((d) => (d.settings = { ...d.settings, ...change }));
  }

  // MARK: Claude's suggestions

  decideProposal(proposalId: string, added: PlanTask[], dismissedTaskIds: string[]) {
    this.mutate((d) => {
      for (const t of added) {
        if (!d.tasks.some((x) => x.id === t.id)) d.tasks.push(t);
        d.proposals[`${proposalId}/${t.id}`] = 'added';
      }
      for (const id of dismissedTaskIds) d.proposals[`${proposalId}/${id}`] = 'dismissed';
    });
  }

  undoProposal(proposalId: string, taskIds: string[]) {
    this.mutate((d) => {
      d.tasks = d.tasks.filter((t) => !taskIds.includes(t.id));
      for (const id of taskIds) delete d.proposals[`${proposalId}/${id}`];
    });
  }

  snapshot(): AppData {
    return cloneData(this.data);
  }
}

export const store = new AppStore();

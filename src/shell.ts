// The main window's job besides drawing itself: load the data, start sync, reminders and the tray,
// and answer the small windows.
import { emit, isTauri, listen, onCloseRequested, openWindow, quitApp, setQuickAddShortcut, setTrayTooltip, showMain } from './bridge';
import { focus } from './focus';
import { parseBrainDump } from './model/brainDump';
import { addDays, dateFromKey, dayKey, isToday } from './model/day';
import { store } from './model/store';
import { isoNow, newId, type PlanTask } from './model/types';
import { Reminders } from './reminders';
import { EV_COMMAND, EV_FOCUS, EV_HELLO, EV_STATE, type Command, type Mirror } from './remote';
import { engine } from './sync/engine';
import { ui } from './ui/state';

export async function registerQuickAdd(accelerator: string): Promise<boolean> {
  return setQuickAddShortcut(accelerator, () => void openWindow('quick'));
}

/** Finishes the task the focus timer is attached to and counts the minutes. */
export function finishFocusTask() {
  const s = focus.state();
  if (s.taskId && s.taskKey) {
    const task = store.task(s.taskId);
    if (task && store.statusOf(task, s.taskKey) !== 'done' && store.toggleDone(task, s.taskKey)) ui.celebrate();
  }
  focus.stop();
  focus.detach();
}

/** Adds what was typed in Quick add: to the plan (with times understood) or to the default list. */
export function quickAdd(text: string, target: 'plan' | 'list'): number {
  const parsed = parseBrainDump(text, 'organize', new Date());
  if (!parsed.length) return 0;
  if (target === 'list') {
    const list = store.defaultList;
    if (!list) return 0;
    for (const p of parsed) store.addItem(p.title, p.priority, list.id, p.emoji);
    return parsed.length;
  }
  const tasks = parsed.map((p, i) => {
    const day = dayKey(addDays(new Date(), p.dayOffset));
    const task: PlanTask = {
      id: newId(), title: p.title, emoji: p.emoji, color: (i * 3 + [...p.title].length) % 10, minutes: p.minutes, timeOfDay: p.timeOfDay,
      repeatDays: [], date: day, startDate: day, excludedDates: [], notes: '', subtasks: [], createdAt: isoNow(),
    };
    if (p.startMinute !== undefined) task.startMinute = p.startMinute;
    return task;
  });
  store.addTasks(tasks);
  return tasks.length;
}

function mirror(): Mirror {
  return { data: store.data, sync: { on: engine.isOn, phase: engine.phase, text: engine.statusText } };
}

let stateTimer: ReturnType<typeof setTimeout> | undefined;
function broadcastState() {
  clearTimeout(stateTimer);
  stateTimer = setTimeout(() => void emit(EV_STATE, mirror()), 60);
}

function broadcastFocus() {
  void emit(EV_FOCUS, focus.state());
}

function trayText(): string {
  const f = focus.state();
  if (f.phase === 'running') return `Orbit · Focus, ${Math.ceil(f.remaining / 60)} min left`;
  if (f.phase === 'paused') return 'Orbit · Focus paused';
  const p = store.dayProgress(new Date());
  return p.total ? `Orbit · ${p.done} of ${p.total} done today` : 'Orbit';
}

let lastTray = '';
function updateTray() {
  const t = trayText();
  if (t === lastTray) return;
  lastTray = t;
  void setTrayTooltip(t);
}

function run(cmd: Command) {
  const task = 'id' in cmd ? store.task(cmd.id) : undefined;
  switch (cmd.type) {
    case 'focus.toggle':
      return focus.toggle();
    case 'focus.stop':
      return void focus.stop();
    case 'focus.reset':
      focus.reset();
      return focus.detach();
    case 'focus.add5':
      return focus.addFiveMinutes();
    case 'focus.minutes':
      return focus.setMinutes(cmd.minutes);
    case 'focus.finishTask':
      return finishFocusTask();
    case 'focus.noise':
      store.updateSettings({ noise: cmd.noise });
      return focus.setNoise(cmd.noise);
    case 'task.done':
      if (task && store.statusOf(task, cmd.key) !== 'done' && store.toggleDone(task, cmd.key)) ui.celebrate();
      return;
    case 'task.skip':
      if (task && store.statusOf(task, cmd.key) !== 'skipped') store.toggleSkip(task, cmd.key);
      return;
    case 'task.tomorrow':
      if (task) store.moveToTomorrow(task, cmd.key);
      return;
    case 'task.focus':
      if (!task || !isToday(dateFromKey(cmd.key))) return;
      if (focus.phase === 'running' || focus.phase === 'paused') focus.stop();
      focus.detach();
      focus.attach(task, cmd.key);
      focus.start();
      return void openWindow('mini');
    case 'quick.add': {
      const n = quickAdd(cmd.text, cmd.target);
      if (n) ui.say(cmd.target === 'plan' ? `Added ${n} to your plan ✨` : `Saved ${n} to ${store.defaultList?.name ?? 'To-do'} ✨`);
      return;
    }
    case 'mood.set': {
      const old = store.mood(cmd.key);
      store.setMood({ mood: cmd.mood, wentWell: old?.wentWell ?? '', tomorrow: old?.tomorrow ?? '', updatedAt: isoNow() }, cmd.key);
      return;
    }
    case 'show':
      if (cmd.screen) ui.set({ screen: cmd.screen });
      return void showMain();
    case 'quickAdd':
      return void openWindow('quick');
    case 'quit':
      return void quit();
  }
}

export async function quit() {
  if (focus.phase === 'running' || focus.phase === 'paused') focus.stop();
  engine.flush();
  await store.saveNow();
  await quitApp();
}

export async function startMain() {
  await store.load();
  focus.onFocused = (minutes) => store.addFocus(minutes);
  focus.setNoise(store.settings.noise);
  await engine.attach(store);
  void new Reminders(store).start();

  store.subscribe(() => (broadcastState(), updateTray()));
  engine.subscribe(broadcastState);
  focus.subscribe(() => (broadcastFocus(), updateTray()));
  await listen(EV_HELLO, () => (broadcastState(), broadcastFocus()));
  await listen<Command>(EV_COMMAND, run);
  updateTray();

  await onCloseRequested(() => store.settings.closeToTray);
  if (store.data.onboarded) void registerQuickAdd(store.settings.quickAddShortcut);
  store.subscribe(() => {
    if (store.data.onboarded && !quickAddRegistered) {
      quickAddRegistered = true;
      void registerQuickAdd(store.settings.quickAddShortcut);
    }
  });
  quickAddRegistered = store.data.onboarded;

  // Keep "today" right when Orbit runs overnight in the tray.
  let today = dayKey(new Date());
  setInterval(() => {
    const now = dayKey(new Date());
    if (now === today) return;
    if (dayKey(ui.cursor) === today) ui.set({ cursor: new Date() });
    today = now;
    store.checkMilestones();
    updateTray();
  }, 60_000);

  // Save before Windows shuts down or the window goes away.
  window.addEventListener('beforeunload', () => void store.saveNow());

  if (!isTauri) {
    // The browser preview opens the small windows as pop-ups.
    window.addEventListener('orbit-preview-window', (e) => {
      const { kind, query } = (e as CustomEvent).detail as { kind: string; query: string };
      const size = { mini: [300, 400], quick: [620, 320], tray: [340, 520], toast: [380, 150] }[kind] ?? [400, 400];
      window.open(`${location.pathname}#/${kind}${query ? `?${query}` : ''}`, `orbit-${kind}`, `width=${size[0]},height=${size[1]}`);
    });
  }
}

let quickAddRegistered = false;

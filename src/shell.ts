// The main window's job besides drawing itself: load the data, start sync, reminders and the tray,
// and answer the small windows.
import { emit, isTauri, listen, notify, openWindow, quitApp, setCloseToTray, setQuickAddShortcut, setTrayTooltip, showMain } from './bridge';
import { focus } from './focus';
import { gemini } from './gemini';
import { calendars } from './calendars';
import { applyLook, playDone } from './look';
import { parseBrainDump } from './model/brainDump';
import { addDays, dateFromKey, dayKey, isToday } from './model/day';
import { store } from './model/store';
import { isoNow, newId, type PlanTask } from './model/types';
import { startPricing } from './pricing';
import { Reminders } from './reminders';
import { EV_AWAKE, EV_COMMAND, EV_FOCUS, EV_HELLO, EV_STATE, type Command, type Mirror } from './remote';
import { engine } from './sync/engine';
import { ui } from './ui/state';

/** Set when another app already owns the quick-add shortcut, so Settings can say so. */
export const quickAddShortcut = { taken: false };

export async function registerQuickAdd(accelerator: string): Promise<boolean> {
  const ok = await setQuickAddShortcut(accelerator, () => void open('quick'));
  quickAddShortcut.taken = !ok;
  return ok;
}

/** Opens a small window, and says so if it can't. */
export async function open(kind: 'mini' | 'quick') {
  try {
    await openWindow(kind);
  } catch (e) {
    console.error(`the ${kind} window`, e);
    ui.say("Couldn't open that window");
  }
}

// MARK: Pop-ups

/** Something to show in the pop-up window. `params` is asked for when its turn comes; undefined means it's no longer needed. */
export interface Popup {
  params: () => Record<string, string> | undefined;
  /** Shown as a Windows notification if the pop-up can't open. */
  title: string;
  body: string;
}

const popups: Popup[] = [];
let popupOpen = false;
let popupTimer: ReturnType<typeof setTimeout> | undefined;

/** There's one pop-up window, so two reminders at the same time take turns. */
export function showPopup(p: Popup) {
  popups.push(p);
  if (!popupOpen) void nextPopup();
}

async function nextPopup() {
  clearTimeout(popupTimer);
  for (let p = popups.shift(); p; p = popups.shift()) {
    const params = p.params();
    if (!params) continue;
    popupOpen = true;
    try {
      await openWindow('toast', params);
      // The pop-up closes itself after a while and says so; don't wait forever if it doesn't.
      popupTimer = setTimeout(() => void nextPopup(), params.kind === 'mood' ? 11 * 60_000 : 150_000);
      return;
    } catch (e) {
      console.error('the pop-up window', e);
      void notify(p.title, p.body);
    }
  }
  popupOpen = false;
}

// MARK: Focus

/** Points the focus timer at a task. A session that's already running for something else ends, and its minutes count. */
export function focusOn(task: PlanTask, key: string) {
  const active = focus.phase === 'running' || focus.phase === 'paused';
  if (active && focus.taskId === task.id && focus.taskKey === key) return;
  if (active) focus.stop();
  focus.attach(task, key);
}

/** A task that starts its own timer: called when it's due, with the minutes that are left of it. */
export function autoStart(task: PlanTask, key: string, minutes: number): boolean {
  if (focus.phase === 'running' || focus.phase === 'paused') return false;
  focus.detach();
  focus.attach(task, key);
  focus.setMinutes(minutes);
  focus.start();
  void open('mini');
  return true;
}

/** Runs a task's timed steps, the ones that aren't ticked yet. */
export function startSteps(task: PlanTask, key: string) {
  if (focus.phase === 'running' || focus.phase === 'paused') focus.stop();
  focus.startSteps(task, key, task.subtasks.filter((s) => !store.isSubtaskDone(s.id, task, key)));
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
    case 'focus.addMinute':
      return focus.addMinute();
    case 'focus.nextStep':
      return focus.nextStep();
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
      focusOn(task, cmd.key);
      if (focus.phase === 'paused') focus.resume();
      else if (focus.phase !== 'running') focus.start();
      return void open('mini');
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
      return void open('quick');
    case 'toast.closed':
      popupOpen = false;
      if (popups.length) setTimeout(() => !popupOpen && void nextPopup(), 500);
      return;
    case 'quit':
      return void quit();
  }
}

export async function quit() {
  if (focus.phase === 'running' || focus.phase === 'paused') focus.stop();
  await store.saveNow();
  // Send the last changes to GitHub first, but don't keep a closed app around for a slow connection.
  await Promise.race([engine.flush(), new Promise((r) => setTimeout(r, 4000))]);
  await store.saveNow();
  await quitApp();
}

/** The first time Orbit closes to the tray, say where it went. */
function wentToTray() {
  if (store.data.dismissedTips.includes('tray')) return;
  store.dismissTip('tray');
  void notify('Orbit is still running', 'Reminders and the focus timer keep going. Find it next to the clock, or turn this off in Settings.');
}

/** Loads what's needed to draw the window. The rest starts in `startServices`, so nothing there can keep it blank. */
export async function startMain() {
  await store.load();
  applyLook(store.settings, true);
  store.subscribe(() => applyLook(store.settings, true));
  store.onDone = () => playDone(store.settings.doneSound);
  void gemini.load();
  focus.onFocused = (minutes) => store.addFocus(minutes, { id: focus.taskId, key: focus.taskKey });
  focus.onFinished = () => ui.celebrate();
  focus.onStepDone = (stepId, taskId, key) => {
    const task = store.task(taskId);
    if (task && !store.isSubtaskDone(stepId, task, key)) store.toggleSubtask(stepId, task, key);
  };
  focus.setNoise(store.settings.noise);
  focus.setAlarm(store.settings.focusAlarm);
  void setCloseToTray(store.settings.closeToTray);
}

export async function startServices() {
  await engine.attach(store).catch((e) => console.error('sync', e));
  void new Reminders(store).start();
  void calendars.load();
  startPricing();

  store.subscribe(() => (broadcastState(), updateTray()));
  engine.subscribe(broadcastState);
  focus.subscribe(() => (broadcastFocus(), updateTray()));
  await listen(EV_HELLO, () => (broadcastState(), broadcastFocus()));
  await listen<Command>(EV_COMMAND, run);
  await listen<boolean>(EV_AWAKE, (awake) => {
    // Nobody can see the animations in the tray, so they rest.
    document.documentElement.toggleAttribute('data-asleep', !awake);
    if (awake) {
      store.checkMilestones();
      void engine.poll();
    } else {
      wentToTray();
    }
  });
  updateTray();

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

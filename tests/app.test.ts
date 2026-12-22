// The parts of the app around the shared logic: startup data, the focus timer, pop-ups, and changing the GitHub token.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { FakeGitHub } from './fakeGitHub';

const files = new Map<string, string>();
const opened: Record<string, string>[] = [];
const notified: string[] = [];
let token: string | null = null;
let popupFails = false;

vi.mock('../src/bridge', () => ({
  isTauri: false,
  readFile: async (n: string) => files.get(n) ?? null,
  writeFile: async (n: string, t: string) => void files.set(n, t),
  removeFile: async (n: string) => void files.delete(n),
  getToken: async () => token,
  setToken: async (t: string) => void (token = t),
  deleteToken: async () => void (token = null),
  deviceName: async () => 'Test PC',
  openWindow: async (kind: string, params: Record<string, string> = {}) => {
    if (popupFails) throw new Error('no window');
    opened.push({ window: kind, ...params });
  },
  notify: async (title: string) => void notified.push(title),
  setTaskbarProgress: async () => {},
}));

const { dialMinutes } = await import('../src/ui/art');
const { clockText, elapsed, FocusTimer, spanText } = await import('../src/focus');
const { repeatDaysFor, repeatKind } = await import('../src/ui/plan/TaskEditor');
const { AppStore } = await import('../src/model/store');
const { decodeItem, emptyData, encodeItem, newId } = await import('../src/model/types');
const { draftForDay, draftForList, draftFromItem, draftToItem, draftToTask, saveDraft } = await import('../src/model/draft');
const { SyncEngine } = await import('../src/sync/engine');
const { showPopup } = await import('../src/shell');

beforeEach(() => {
  files.clear();
  opened.length = 0;
  notified.length = 0;
  token = null;
  popupFails = false;
});

describe('task editor', () => {
  it('knows every kind of repeat, whatever the order of the days', () => {
    expect(repeatKind([])).toBe('once');
    expect(repeatKind([7, 1])).toBe('weekends');
    expect(repeatKind([6, 5, 4, 3, 2])).toBe('weekdays');
    expect(repeatKind([1, 2, 3, 4, 5, 6, 7])).toBe('daily');
    expect(repeatKind([2, 4])).toBe('custom');
    for (const kind of ['once', 'weekends', 'weekdays', 'daily'] as const) expect(repeatKind(repeatDaysFor(kind, [3]))).toBe(kind);
    expect(repeatDaysFor('custom', [6, 2])).toEqual([2, 6]);
  });
});

describe('focus timer', () => {
  it('sets minutes from the ring without jumping past the top', () => {
    const at = (minutes: number, current: number | null) => {
      const a = (minutes / 60) * Math.PI * 2;
      const currentTarget = { getBoundingClientRect: () => ({ left: 0, top: 0, width: 200, height: 200 }) } as unknown as Element;
      return dialMinutes({ clientX: 100 + 80 * Math.sin(a), clientY: 100 - 80 * Math.cos(a), currentTarget }, current);
    };
    expect(at(15, null)).toBe(15);
    expect(at(55, null)).toBe(55);
    expect(at(60, null)).toBe(60);
    expect(at(3, 58)).toBe(60);
    expect(at(57, 4)).toBe(1);
  });

  it('shows what is left as a clock, and when it ends', () => {
    expect([42.2, 60, 61, 1500, 3750].map(clockText)).toEqual(['0:43', '1:00', '1:01', '25:00', '1:02:30']);
    const startedAt = new Date(2026, 5, 1, 14, 4).getTime();
    expect(spanText({ phase: 'running', startedAt }, 1500, startedAt).replace(/\u202f/g, ' ')).toMatch(/^(2:04 PM|14:04) → (2:29 PM|14:29)$/);
    expect(spanText({ phase: 'paused', startedAt }, 1500, startedAt)).toMatch(/^Started .* · paused$/);
    expect([elapsed(1500, 1500), elapsed(1500, 375), elapsed(1500, 0), elapsed(0, 0)]).toEqual([0, 0.75, 1, 0]);
  });

  it('counts a session once, including added time', () => {
    vi.useFakeTimers();
    const f = new FocusTimer();
    const minutes: number[] = [];
    let finished = 0;
    f.onFocused = (m) => minutes.push(m);
    f.onFinished = () => finished++;
    f.setMinutes(1);
    f.start();
    f.addMinute();
    f.addMinute();
    vi.advanceTimersByTime(4 * 60_000);
    expect([minutes, finished, f.phase]).toEqual([[3], 1, 'finished']);
    f.stop();
    expect(minutes).toEqual([3]);
    vi.useRealTimers();
  });

  it('keeps quiet at the end when the alarm is off', () => {
    vi.useFakeTimers();
    const f = new FocusTimer();
    for (const alarm of [true, false]) {
      f.setAlarm(alarm);
      f.setMinutes(1);
      f.start();
      vi.advanceTimersByTime(61_000);
    }
    expect(notified.length).toBe(1);
    vi.useRealTimers();
  });
});

describe('moving tasks and items', () => {
  const day = '2026-06-01';
  const setUp = (repeatDays: number[] = []) => {
    const store = new AppStore();
    const list = store.addList('Work', '💼');
    const draft = { ...draftForDay(day, 'morning'), title: 'Write report', minutes: 45, notes: 'Two pages', steps: [{ id: newId(), title: 'Open the file' }], repeatDays };
    store.addTask(draftToTask(draft));
    return { store, list, task: store.data.tasks[0] };
  };

  it('moves a task to another day, and only one day of a routine', () => {
    const one = setUp();
    one.store.moveTask(one.task, day, '2026-06-04');
    expect(one.store.data.tasks.map((t) => t.date)).toEqual(['2026-06-04']);
    const routine = setUp([1, 2, 3, 4, 5, 6, 7]);
    routine.store.moveTask(routine.task, day, '2026-06-04');
    const [rest, moved] = routine.store.data.tasks;
    expect([rest.excludedDates, moved.date, moved.repeatDays, moved.title]).toEqual([[day], '2026-06-04', [], 'Write report']);
  });

  it('takes a task to a list with its length, steps and notes, and back to a day', () => {
    const { store, list, task } = setUp();
    store.moveToList(task, day, list);
    expect(store.data.tasks).toEqual([]);
    const item = store.data.lists.find((l) => l.id === list)!.items[0];
    expect([item.title, item.minutes, item.notes, item.subtasks?.[0].title]).toEqual(['Write report', 45, 'Two pages', 'Open the file']);
    store.scheduleToday(item);
    expect([store.data.tasks[0].minutes, store.data.tasks[0].notes, store.data.tasks[0].subtasks.length]).toEqual([45, 'Two pages', 1]);
    // Edited to go on a day instead: it leaves the list.
    const back = saveDraft({ ...draftFromItem(item, list), listId: undefined, day }, store);
    expect([back?.date, store.data.lists.find((l) => l.id === list)!.items.length]).toEqual([day, 0]);
  });

  it('leaves a routine in place when one day of it goes to a list', () => {
    const { store, list, task } = setUp([1, 2, 3, 4, 5, 6, 7]);
    store.moveToList(task, day, list);
    expect([store.data.tasks[0].excludedDates, store.data.lists.find((l) => l.id === list)!.items.length]).toEqual([[day], 1]);
  });

  it('writes an item without extras exactly as before', () => {
    const plain = draftToItem({ ...draftForList('x', 'none'), title: 'Milk' });
    expect(Object.keys(encodeItem(plain)).sort()).toEqual(['createdAt', 'done', 'emoji', 'id', 'priority', 'title']);
    const full = decodeItem({ ...encodeItem(plain), minutes: 20, notes: 'Oat', subtasks: [{ id: newId(), title: 'Find a bag' }] })!;
    expect(decodeItem(encodeItem(full))).toEqual(full);
  });
});

describe('reminder pop-ups', () => {
  const popup = (title: string, wanted = true) => ({ title, body: '', params: () => (wanted ? { title } : undefined) });

  it('take turns, skip what is no longer needed, and fall back to a Windows notification', async () => {
    vi.useFakeTimers();
    showPopup(popup('one'));
    showPopup(popup('gone', false));
    showPopup(popup('two'));
    await vi.advanceTimersByTimeAsync(1000);
    expect(opened.map((o) => o.title)).toEqual(['one']);
    // Nobody closes it: the next one still gets its turn.
    await vi.advanceTimersByTimeAsync(151_000);
    expect(opened.map((o) => o.title)).toEqual(['one', 'two']);
    await vi.advanceTimersByTimeAsync(151_000);
    popupFails = true;
    showPopup(popup('three'));
    await vi.advanceTimersByTimeAsync(1000);
    expect(notified).toEqual(['three']);
    vi.useRealTimers();
  });
});

describe('store', () => {
  it('reset erases the plan but keeps this PC’s settings, and saves it', async () => {
    const store = new AppStore();
    store.replace({ ...emptyData(), userName: 'Sam', onboarded: true, totalCompleted: 9 });
    store.updateSettings({ quickAddShortcut: 'Alt+Shift+O' });
    await store.resetEverything();
    expect([store.data.userName, store.data.onboarded, store.data.totalCompleted, store.settings.quickAddShortcut]).toEqual(['', false, 0, 'Alt+Shift+O']);
    expect(JSON.parse(files.get('orbit-data.json')!).onboarded).toBe(false);
  });

  it('the intro only changes reminders when they were asked about', () => {
    const store = new AppStore();
    store.completeOnboarding('Sam', [], [], false);
    expect(store.settings.notifications).toBe(false);
    store.completeOnboarding('Sam', [], ['groceries']);
    store.completeOnboarding('Sam', [], ['groceries']);
    expect(store.settings.notifications).toBe(false);
    expect(store.data.lists.filter((l) => l.templateId === 'groceries')).toHaveLength(1);
  });
});

describe('sync engine', () => {
  it('takes a new token without disconnecting, and sends what changed while it was locked out', async () => {
    const github = new FakeGitHub();
    vi.stubGlobal('fetch', github.fetch);
    const store = new AppStore();
    store.replace({ ...emptyData(), onboarded: true });
    const engine = new SyncEngine();
    await engine.attach(store);
    await engine.connect(FakeGitHub.target(), FakeGitHub.token, 'keepThisDevice');
    expect(engine.phase).toBe('idle');
    const [file] = github.names();

    await engine.changeToken('expired');
    expect([engine.phase, engine.repoName]).toEqual(['failed', 'me/orbit-data']);
    const id = newId();
    store.addTask({ id, title: 'While locked out', emoji: '✨', color: 0, minutes: 5, timeOfDay: 'anytime', repeatDays: [], date: '2026-12-22', startDate: '2026-12-22', excludedDates: [], notes: '', subtasks: [], createdAt: new Date().toISOString() });

    await engine.changeToken(FakeGitHub.token);
    expect([engine.phase, token, github.names()]).toEqual(['idle', FakeGitHub.token, [file]]);
    expect(github.text(file)).toContain(`task/${id}`);

    // Quitting waits for the last change to be sent.
    store.deleteTask(store.task(id)!);
    await engine.flush();
    expect(JSON.parse(github.text(file)!).records[`task/${id}`].deleted).toBe(true);
    await engine.disconnect();
    expect([engine.isOn, engine.lostToken, token]).toEqual([false, false, null]);
    vi.unstubAllGlobals();
  });
});

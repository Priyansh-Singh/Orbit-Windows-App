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
const { dialText, FocusTimer } = await import('../src/focus');
const { repeatDaysFor, repeatKind } = await import('../src/ui/plan/TaskEditor');
const { AppStore } = await import('../src/model/store');
const { emptyData, newId } = await import('../src/model/types');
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

  it('counts seconds in the last minute', () => {
    expect(dialText('idle', 25, 1500)).toEqual(['25', 'MINS']);
    expect(dialText('running', 25, 61)).toEqual(['2', 'MINS LEFT']);
    expect(dialText('running', 25, 42.2)).toEqual(['43', 'SECONDS']);
    expect(dialText('paused', 25, 600)).toEqual(['10', 'PAUSED']);
    expect(dialText('finished', 25, 0)).toEqual(['0', 'DONE']);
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
    f.addFiveMinutes();
    vi.advanceTimersByTime(7 * 60_000);
    expect([minutes, finished, f.phase]).toEqual([[6], 1, 'finished']);
    f.stop();
    expect(minutes).toEqual([6]);
    vi.useRealTimers();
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

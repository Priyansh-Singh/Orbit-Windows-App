// The iPhone app's shared logic tests (Tests/LogicTests/main.swift), ported case for case.
// docs/sync-v2.md: "Every app must produce the same result from the same files."
import { describe, expect, it } from 'vitest';
import { emptyData, newId, type AppData, type PlanTask, type TimeOfDay, type TodoItem } from '../src/model/types';
import { mergeV1, shared } from '../src/sync/syncMerge';
import {
  connect, cycle, decodeDeviceFile, decodeState, encodeDeviceFile, encodeState, legacyFile, newState, ownFile, view,
  type ConnectChoice, type LegacyEnvelope, type SyncDeviceFile, type SyncLocalState,
} from '../src/sync/syncV2';
import { stableStringify } from '../src/sync/json';
import { GitHubError, GitHubStorage, parseTarget } from '../src/sync/github';
import { runCycle, snapshot } from '../src/sync/runner';
import { parseBrainDump } from '../src/model/brainDump';
import { FakeGitHub } from './fakeGitHub';

const day = '2026-12-14';

function task(title: string, tod: TimeOfDay = 'anytime', repeating = false): PlanTask {
  const t: PlanTask = {
    id: newId(), title, emoji: '✨', color: 0, minutes: 10, timeOfDay: tod,
    repeatDays: repeating ? [1, 2, 3, 4, 5, 6, 7] : [], startDate: day, excludedDates: [], notes: '', subtasks: [],
    createdAt: new Date().toISOString(),
  };
  if (!repeating) t.date = day;
  return t;
}

const item = (title: string, emoji: string): TodoItem => ({ id: newId(), title, emoji, priority: 'none', done: false, createdAt: new Date().toISOString() });
const titles = (d: AppData) => new Set(d.tasks.map((t) => t.title));
const set = (...xs: string[]) => new Set(xs);
const clone = <T>(x: T): T => structuredClone(x);

describe('Orbit 1 merge', () => {
  it('keeps adds, deletes and edits from both devices', () => {
    const base = emptyData();
    base.tasks = [task('A'), task('B'), task('C')];
    const local = clone(base);
    local.tasks.push(task('Local new'));
    local.tasks = local.tasks.filter((t) => t.title !== 'C');
    const remote = clone(base);
    remote.tasks.push(task('Remote new'));
    remote.tasks = remote.tasks.filter((t) => t.title !== 'B');
    remote.tasks.find((t) => t.title === 'A')!.minutes = 45;
    const merged = mergeV1(base, local, remote);
    expect(titles(merged)).toEqual(set('A', 'Local new', 'Remote new'));
    expect(merged.tasks.find((t) => t.title === 'A')?.minutes).toBe(45);
  });

  it('both edited: this device wins; an edit beats a delete', () => {
    const base = emptyData();
    base.tasks = [task('Shared')];
    const local = clone(base);
    local.tasks[0].minutes = 20;
    const remote = clone(base);
    remote.tasks[0].minutes = 30;
    expect(mergeV1(base, local, remote).tasks[0].minutes).toBe(20);
    const deletedHere = clone(base);
    deletedHere.tasks = [];
    expect(mergeV1(base, deletedHere, remote).tasks[0]?.minutes).toBe(30);
  });

  it('merges day statuses and steps', () => {
    const base = emptyData();
    const x = task('X'), y = task('Y'), z = task('Z');
    base.tasks = [x, y, z];
    base.status = { [day]: { [z.id]: 'done' } };
    const local = clone(base);
    local.status[day][x.id] = 'done';
    delete local.status[day][z.id];
    const remote = clone(base);
    remote.status[day][y.id] = 'skipped';
    const merged = mergeV1(base, local, remote);
    expect(merged.status[day]?.[x.id]).toBe('done');
    expect(merged.status[day]?.[y.id]).toBe('skipped');
    expect(merged.status[day]?.[z.id]).toBeUndefined();

    const stepsBase = emptyData();
    stepsBase.subtaskDone = { [`${day}|${x.id}`]: ['s1'] };
    const stepsLocal = clone(stepsBase);
    stepsLocal.subtaskDone[`${day}|${x.id}`] = ['s1', 's2'];
    const stepsRemote = clone(stepsBase);
    stepsRemote.subtaskDone = {};
    expect(mergeV1(stepsBase, stepsLocal, stepsRemote).subtaskDone[`${day}|${x.id}`]).toEqual(['s2']);
  });

  it('merges lists', () => {
    const base = emptyData();
    const groceries = { id: newId(), name: 'Groceries', emoji: '🛒', templateId: 'groceries', isDefault: false, items: [item('Eggs', '🥚')] };
    base.lists.push(groceries);
    const local = clone(base);
    local.lists[1].name = 'Food shop';
    const remote = clone(base);
    remote.lists[1].items.push(item('Milk', '🥛'));
    remote.lists[0].items.push(item('Call bank', '📞'));
    const merged = mergeV1(base, local, remote);
    const shop = merged.lists.find((l) => l.id === groceries.id);
    expect(shop?.name).toBe('Food shop');
    expect(shop?.items.map((i) => i.title)).toEqual(['Eggs', 'Milk']);
    expect(merged.lists.find((l) => l.isDefault)?.items.length).toBe(1);
  });

  it('two To-do lists become one', () => {
    const local = emptyData();
    local.lists[0].items = [item('Here', '📝')];
    const remote = emptyData();
    remote.lists[0].items = [item('There', '📝')];
    const merged = mergeV1(undefined, local, remote);
    expect(merged.lists.filter((l) => l.isDefault).length).toBe(1);
    expect(new Set(merged.lists[0].items.map((i) => i.title))).toEqual(set('Here', 'There'));
  });

  it('combines duplicate routines', () => {
    const mine = task('Shower', 'morning', true);
    const theirs = task('Shower', 'morning', true);
    const local = emptyData();
    local.tasks = [mine];
    local.status = { '2026-12-13': { [mine.id]: 'done' } };
    const remote = emptyData();
    remote.tasks = [theirs, task('Gym', 'evening', true)];
    remote.status = { '2026-12-12': { [theirs.id]: 'skipped' } };
    const merged = mergeV1(undefined, local, remote);
    expect(merged.tasks.filter((t) => t.title === 'Shower').length).toBe(1);
    expect(titles(merged).has('Gym')).toBe(true);
    expect(merged.status['2026-12-12']?.[mine.id]).toBe('skipped');
  });

  it('adds up counters and keeps per-device fields', () => {
    const base = emptyData();
    base.totalCompleted = 10;
    base.focusMinutes = { [day]: 10 };
    base.activeDays = ['2026-12-12'];
    base.unlockedMilestones = [1];
    const local = clone(base);
    local.totalCompleted = 12;
    local.focusMinutes[day] = 25;
    local.activeDays.push('2026-12-13');
    local.settings.haptics = false;
    local.dismissedTips = ['focus'];
    const remote = clone(base);
    remote.totalCompleted = 11;
    remote.focusMinutes[day] = 20;
    remote.focusMinutes['2026-12-13'] = 15;
    remote.activeDays.push(day);
    remote.unlockedMilestones = [1, 3];
    remote.bestStreak = 3;
    remote.userName = 'Sam';
    const merged = mergeV1(base, local, remote);
    expect(merged.totalCompleted).toBe(13);
    expect(merged.focusMinutes).toEqual({ [day]: 35, '2026-12-13': 15 });
    expect(merged.activeDays).toEqual(['2026-12-12', '2026-12-13', day]);
    expect(merged.unlockedMilestones).toEqual([1, 3]);
    expect(merged.bestStreak).toBe(3);
    expect(merged.userName).toBe('Sam');
    expect(merged.settings.haptics).toBe(false);
    expect(merged.dismissedTips).toEqual(['focus']);
    expect(mergeV1(undefined, local, remote).totalCompleted).toBe(12);
  });

  it('converges', () => {
    const base = emptyData();
    base.tasks = [task('One'), task('Two')];
    const a = clone(base);
    a.tasks.push(task('From A'));
    const b = clone(base);
    b.tasks.push(task('From B'));
    const bMerged = mergeV1(base, b, a);
    const aMerged = mergeV1(a, a, bMerged);
    expect(shared(aMerged)).toEqual(shared(bMerged));
    const again = mergeV1(bMerged, bMerged, aMerged);
    expect(shared(again)).toEqual(shared(aMerged));
  });
});

// MARK: Sync format 2

const second = (n: number) => 1_800_000_000_000 + n * 1000;

function roundTrip(file: SyncDeviceFile): SyncDeviceFile {
  return decodeDeviceFile(JSON.parse(stableStringify(encodeDeviceFile(file), true)), 'test');
}

class TestDevice {
  state: SyncLocalState;
  constructor(public id: string, public data: AppData = emptyData()) {
    this.state = newState(id);
  }
  get file() {
    return roundTrip(ownFile(this.state, this.id, 'test', second(0)));
  }
  sync(others: SyncDeviceFile[], time: number) {
    this.data = cycle(this.data, this.state, others, time);
    // Saved and read back, as the app does between launches.
    this.state = decodeState(JSON.parse(JSON.stringify(encodeState(this.state))))!;
  }
  connect(choice: ConnectChoice, others: SyncDeviceFile[], time: number) {
    this.data = connect(choice, this.data, this.state, others, time);
    this.sync(others, time);
  }
}

function pair(start: AppData): [TestDevice, TestDevice] {
  const onboarded = clone(start);
  onboarded.onboarded = true;
  const a = new TestDevice('aaaa', onboarded);
  a.sync([], second(0));
  const b = new TestDevice('bbbb');
  b.connect('useFolderCopy', [a.file], second(1));
  return [a, b];
}

const has = (d: AppData, id: string) => d.tasks.some((t) => t.id === id);

describe('sync format 2', () => {
  it('version 1 bug is reproduced, and version 2 loses nothing', () => {
    const start = emptyData();
    start.tasks = [task('Old')];
    const aLocal = clone(start);
    aLocal.tasks.push(task('Added on A'));
    const folderAfterA = mergeV1(start, aLocal, start);
    const bLocal = clone(start);
    bLocal.tasks.push(task('Added on B'));
    const folderAfterB = mergeV1(start, bLocal, start);
    const aLater = mergeV1(folderAfterA, folderAfterA, folderAfterB);
    expect(titles(aLater).has('Added on A')).toBe(false);

    const [a, b] = pair(start);
    const aBefore = a.file;
    a.data.tasks.push(task('Added on A'));
    a.sync([b.file], second(2));
    b.data.tasks.push(task('Added on B'));
    b.sync([aBefore], second(3));
    a.sync([b.file], second(4));
    b.sync([a.file], second(5));
    expect(titles(a.data)).toEqual(set('Old', 'Added on A', 'Added on B'));
    expect(titles(b.data)).toEqual(set('Old', 'Added on A', 'Added on B'));
    expect(shared(a.data)).toEqual(shared(b.data));
    const ownBefore = clone(a.state.own);
    a.sync([b.file], second(6));
    expect(a.state.own).toEqual(ownBefore);
  });

  it('an edit beats a deletion that did not see it; one that saw it wins', () => {
    const sharedTask = task('Shared');
    const start = emptyData();
    start.tasks = [sharedTask];
    const [a, b] = pair(start);
    const aOld = a.file;
    const bOld = b.file;
    b.data.tasks.find((t) => t.id === sharedTask.id)!.minutes = 45;
    b.sync([aOld], second(2));
    a.data.tasks = a.data.tasks.filter((t) => t.id !== sharedTask.id);
    a.sync([bOld], second(3));
    a.sync([b.file], second(4));
    b.sync([a.file], second(5));
    expect(a.data.tasks.find((t) => t.id === sharedTask.id)?.minutes).toBe(45);
    expect(b.data.tasks.find((t) => t.id === sharedTask.id)?.minutes).toBe(45);
    a.data.tasks = a.data.tasks.filter((t) => t.id !== sharedTask.id);
    a.sync([b.file], second(6));
    b.sync([a.file], second(7));
    expect(has(a.data, sharedTask.id) || has(b.data, sharedTask.id)).toBe(false);
  });

  it('ticks and unticks travel', () => {
    const gym = task('Gym');
    const start = emptyData();
    start.tasks = [gym];
    const [a, b] = pair(start);
    (a.data.status[day] ??= {})[gym.id] = 'done';
    a.sync([b.file], second(2));
    b.sync([a.file], second(3));
    expect(b.data.status[day]?.[gym.id]).toBe('done');
    delete b.data.status[day][gym.id];
    b.sync([a.file], second(4));
    a.sync([b.file], second(5));
    expect(a.data.status[day]?.[gym.id]).toBeUndefined();
  });

  it('counters add up', () => {
    const [a, b] = pair(emptyData());
    a.data.totalCompleted += 2;
    a.data.focusMinutes[day] = 20;
    a.sync([b.file], second(2));
    b.data.totalCompleted += 3;
    b.data.focusMinutes[day] = 15;
    b.sync([a.file], second(3));
    a.sync([b.file], second(4));
    expect([a.data.totalCompleted, b.data.totalCompleted]).toEqual([5, 5]);
    expect([a.data.focusMinutes[day], b.data.focusMinutes[day]]).toEqual([35, 35]);
    b.data.totalCompleted -= 1;
    b.sync([a.file], second(5));
    a.sync([b.file], second(6));
    expect([a.data.totalCompleted, b.data.totalCompleted]).toEqual([4, 4]);
  });

  it('two fresh To-do lists become one, and deletions travel', () => {
    const a = new TestDevice('aaaa');
    a.data.lists[0].items = [item('Milk', '🥛')];
    a.sync([], second(0));
    const b = new TestDevice('bbbb');
    b.data.lists[0].items = [item('Eggs', '🥚')];
    b.connect('mergeBoth', [a.file], second(1));
    a.sync([b.file], second(2));
    for (const device of [a, b]) {
      const lists = device.data.lists.filter((l) => l.isDefault);
      expect(lists.length).toBe(1);
      expect(new Set(lists[0]?.items.map((i) => i.title))).toEqual(set('Milk', 'Eggs'));
    }
    const list = b.data.lists.find((l) => l.isDefault)!;
    list.items = list.items.filter((i) => i.title !== 'Milk');
    b.sync([a.file], second(3));
    a.sync([b.file], second(4));
    expect(a.data.lists.find((l) => l.isDefault)?.items.map((i) => i.title)).toEqual(['Eggs']);
  });

  it('reads Orbit.json as a device that never changes', () => {
    const old = emptyData();
    old.tasks = [task('From v1')];
    old.totalCompleted = 10;
    old.focusMinutes = { [day]: 30 };
    const envelope: LegacyEnvelope = { format: 1, updatedAt: second(0), deviceName: 'Old iPhone', data: old };
    const legacy = roundTrip(legacyFile(envelope));
    const b = new TestDevice('bbbb');
    b.connect('useFolderCopy', [legacy], second(1));
    expect(titles(b.data)).toEqual(set('From v1'));
    expect(b.data.totalCompleted).toBe(10);
    expect(b.data.focusMinutes[day]).toBe(30);
  });

  it('keep only this device replaces the folder', () => {
    const a = new TestDevice('aaaa');
    a.data.tasks = [task('Only on A')];
    a.data.totalCompleted = 5;
    a.sync([], second(0));
    const b = new TestDevice('bbbb');
    b.data.tasks = [task('Only on B')];
    b.data.totalCompleted = 2;
    b.connect('keepThisDevice', [a.file], second(1));
    a.sync([b.file], second(2));
    expect(titles(a.data)).toEqual(set('Only on B'));
    expect(titles(b.data)).toEqual(set('Only on B'));
    expect([a.data.totalCompleted, b.data.totalCompleted]).toEqual([2, 2]);
  });

  it('round-trips a file', () => {
    const data = emptyData();
    const t = task('Round trip');
    data.tasks = [t];
    data.status = { [day]: { [t.id]: 'done' } };
    const device = new TestDevice('aaaa', data);
    device.sync([], second(0));
    const file = device.file;
    expect(file.format).toBe(2);
    expect(file.records['task/' + t.id]).toBeDefined();
    expect(file.records[`status/${day}|${t.id}`]?.value).toBe('done');
    const raw = stableStringify(encodeDeviceFile(file));
    expect(raw).toContain('"at":"2027-01-15T08:00:00.000Z"');
    const back = view([file], emptyData()).data;
    expect(back.tasks.map((x) => x.id)).toEqual([t.id]);
    expect(back.tasks[0].title).toBe(t.title);
    expect(back.tasks[0].minutes).toBe(t.minutes);
    expect(back.status).toEqual(data.status);
  });

  it('reads a file the iPhone wrote, and writes nothing back for it', () => {
    // A record exactly as Swift's encoder writes a PlanTask (optional fields left out, dates with milliseconds).
    const id = '6B1E0C9A-3F4D-4A5B-9C8D-7E6F5A4B3C2D';
    const phone: SyncDeviceFile = decodeDeviceFile({
      format: 2,
      device: { id: '3f0c0000-0000-4000-8000-000000000000', name: "Priyansh's iPhone", app: 'Orbit for iPhone' },
      savedAt: '2026-12-16T09:02:11.481Z',
      records: {
        [`task/${id}`]: { at: '2026-12-16T09:01:58.120Z', value: { color: 6, createdAt: '2026-12-16T09:01:58.000Z', emoji: '💪', excludedDates: [], id, minutes: 60, notes: '', repeatDays: [2, 4, 6], startDate: '2026-12-14', startMinute: 1080, subtasks: [{ id: 'A0000000-0000-4000-8000-000000000001', title: 'Pack bag' }], timeOfDay: 'evening', title: 'Gym' } },
        [`status/2026-12-16|${id}`]: { at: '2026-12-16T09:02:03.004Z', value: 'done' },
        'list/default': { at: '2026-12-15T10:00:00.000Z', value: { emoji: '✅', id: 'B0000000-0000-4000-8000-000000000002', isDefault: true, name: 'To-do', order: 0 } },
        'item/default/C0000000-0000-4000-8000-000000000003': { at: '2026-12-15T18:40:00.000Z', value: { createdAt: '2026-12-15T18:39:00.000Z', done: false, emoji: '🖨️', id: 'C0000000-0000-4000-8000-000000000003', order: 0, priority: 'none', title: 'Buy printer ink' } },
        'item/default/D0000000-0000-4000-8000-000000000004': { at: '2026-12-15T18:41:00.000Z', deleted: true, seen: '2026-12-15T17:12:09.500Z' },
        'mood/2026-12-15': { at: '2026-12-15T21:00:00Z', value: { mood: 3, tomorrow: '', updatedAt: '2026-12-15T21:00:00Z', wentWell: 'Walked' } },
        'count/completed/3f0c0000-0000-4000-8000-000000000000': { at: '2026-12-16T09:02:03.004Z', value: 148 },
        'profile/name': { at: '2026-12-01T09:00:00.000Z', value: 'Priyansh' },
        'profile/onboarded': { at: '2026-12-01T09:00:00.000Z', value: true },
      },
    }, 'Orbit-3f0c.json');
    const pc = new TestDevice('bbbb');
    pc.connect('useFolderCopy', [phone], second(10));
    expect(pc.data.userName).toBe('Priyansh');
    expect(pc.data.tasks[0].title).toBe('Gym');
    expect(pc.data.tasks[0].subtasks[0].title).toBe('Pack bag');
    expect(pc.data.status['2026-12-16'][id]).toBe('done');
    expect(pc.data.lists[0].items.map((i) => i.title)).toEqual(['Buy printer ink']);
    expect(pc.data.moods['2026-12-15'].wentWell).toBe('Walked');
    expect(pc.data.totalCompleted).toBe(148);
    pc.sync([phone], second(20));
    // Nothing the PC only read becomes its own change (no echo, no endless rewrites).
    expect(Object.keys(pc.state.own)).toEqual([]);
  });
});

// MARK: GitHub storage

const gitHubError = async (work: () => Promise<unknown>) => {
  try {
    await work();
    return undefined;
  } catch (e) {
    return e instanceof GitHubError ? e : undefined;
  }
};

describe('GitHub storage', () => {
  it('parses repository names', () => {
    const mine = { owner: 'me', repo: 'orbit-data' };
    expect(parseTarget('me/orbit-data')).toEqual(mine);
    expect(parseTarget(' https://github.com/me/orbit-data.git ')).toEqual(mine);
    expect(parseTarget('github.com/me/orbit-data/')).toEqual(mine);
    expect(parseTarget('orbit-data')).toBeUndefined();
    expect(parseTarget('me/orbit data')).toBeUndefined();
  });

  it('talks to GitHub like the iPhone app', async () => {
    const server = new FakeGitHub();
    const f = server.fetch;
    expect((await gitHubError(() => new GitHubStorage(FakeGitHub.target(), 'wrong', f).check()))?.kind).toBe('badToken');
    const missing = await gitHubError(() => new GitHubStorage({ owner: 'me', repo: 'nope' }, FakeGitHub.token, f).check());
    expect(missing?.kind).toBe('noRepo');
    expect(missing?.repo).toBe('me/nope');

    const storage = new GitHubStorage(FakeGitHub.target(), FakeGitHub.token, f);
    expect(await gitHubError(() => storage.check())).toBeUndefined();
    expect(await storage.list()).toEqual([]);
    await storage.write('Orbit-x.json', 'one', 'test');
    expect(server.text('Orbit-x.json')).toBe('one');
    const entries = await storage.list();
    expect(entries.map((e) => e.name)).toEqual(['Orbit-x.json']);
    expect(await storage.read(entries[0])).toBe('one');

    const signature = await storage.signature(true);
    const quietBefore = server.notModified;
    expect(signature).toBeDefined();
    expect(await storage.signature(true)).toBe(signature);
    expect(server.notModified).toBe(quietBefore + 1);

    await storage.write('Orbit-x.json', 'two', 'test');
    expect(server.text('Orbit-x.json')).toBe('two');
    server.conflictNextWrite = true;
    await storage.write('Orbit-x.json', 'three ✨', 'test');
    expect(server.text('Orbit-x.json')).toBe('three ✨');

    const other = new GitHubStorage(FakeGitHub.target(), FakeGitHub.token, f);
    expect(await other.signature(true)).not.toBe(signature);

    server.rateLimitNext = true;
    const limited = await gitHubError(() => storage.signature(true));
    expect(limited?.kind).toBe('rateLimited');
    expect(limited!.until).toBeGreaterThan(Date.now());
  });

  it('syncs a phone and a PC through a repository', async () => {
    const server = new FakeGitHub();
    server.put('README.md', '# orbit-data');
    const start = emptyData();
    start.onboarded = true;
    start.userName = 'Priyansh';
    start.tasks = [task('Old'), task('Gym')];
    const phone = { id: 'aaaa', name: 'iPhone', app: 'Orbit for iPhone' };
    const pc = { id: 'bbbb', name: 'PC', app: 'Orbit for Windows' };
    const phoneRepo = new GitHubStorage(FakeGitHub.target(), FakeGitHub.token, server.fetch);
    const pcRepo = new GitHubStorage(FakeGitHub.target(), FakeGitHub.token, server.fetch);

    let r = await runCycle(phoneRepo, start, 'keepThisDevice', phone, undefined, second(0));
    let a = r.merged;
    let phoneState = r.state;
    expect(server.names()).toEqual(['Orbit-aaaa.json', 'README.md']);
    const found = await snapshot(pcRepo, pc.id, emptyData());
    expect(found?.deviceName).toBe('iPhone');
    expect(found?.data.tasks.length).toBe(2);

    r = await runCycle(pcRepo, emptyData(), 'useFolderCopy', pc, undefined, second(1));
    let b = r.merged;
    let pcState = r.state;
    expect(titles(b)).toEqual(set('Old', 'Gym'));
    expect(b.onboarded).toBe(true);
    expect(b.userName).toBe('Priyansh');

    a.tasks.push(task('From A'));
    b.tasks = b.tasks.filter((t) => t.title !== 'Gym');
    b.tasks.push(task('From B'));
    r = await runCycle(phoneRepo, a, undefined, phone, phoneState, second(10));
    [a, phoneState] = [r.merged, r.state];
    r = await runCycle(pcRepo, b, undefined, pc, pcState, second(11));
    [b, pcState] = [r.merged, r.state];
    r = await runCycle(phoneRepo, a, undefined, phone, phoneState, second(12));
    [a, phoneState] = [r.merged, r.state];
    expect(titles(a)).toEqual(set('Old', 'From A', 'From B'));
    expect(titles(b)).toEqual(titles(a));

    const writes = server.writes;
    const reads = server.blobReads;
    const quiet = await runCycle(phoneRepo, a, undefined, phone, phoneState, second(20));
    expect(quiet.wrote).toBe(false);
    expect(server.writes).toBe(writes);
    expect(server.blobReads).toBe(reads);
    expect(server.commitMessages.every((m) => m.startsWith('Orbit: saved from '))).toBe(true);
    void pcState;
  });
});

describe('brain dump', () => {
  it('reads plain language like the iPhone app', () => {
    const now = new Date(2026, 11, 14, 9, 0, 0);
    const parsed = parseBrainDump('call mom tomorrow at 5pm, gym at 6, finish the report asap, buy mac and cheese', 'organize', now);
    expect(parsed.map((t) => t.title)).toEqual(['Call mom', 'Gym', 'Finish the report', 'Buy mac and cheese']);
    expect(parsed[0].dayOffset).toBe(1);
    expect(parsed[0].startMinute).toBe(17 * 60);
    expect(parsed[1].startMinute).toBe(18 * 60);
    expect(parsed[2].priority).toBe('high');
  });
});

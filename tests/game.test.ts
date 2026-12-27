// The rules of the game (src/game), against what the rule book promises.
import { describe, expect, it } from 'vitest';
import { KINDS, listFor, match, pointsAt, sameAs } from '../src/game/match';
import { act, levelFor, plusDays, reachedAt, same, settle, suggestGoal, view, weekOf, type Action, type GameInput } from '../src/game/rules';
import { decodeAppData, emptyData, type AppData, type PlanTask } from '../src/model/types';
import { cycle, newState, ownFile, view as merged, type SyncDeviceFile } from '../src/sync/syncV2';
import { worldOf } from '../src/game/worldNames';

const D = '2027-03-10'; // a Wednesday
let n = 0;
const task = (title: string, minutes: number, more: Partial<PlanTask> = {}): PlanTask => ({ id: `00000000-0000-4000-8000-${String(++n).padStart(12, '0')}`, title, emoji: '✨', color: 0, minutes, timeOfDay: 'anytime', repeatDays: [], date: D, startDate: D, excludedDates: [], notes: '', subtasks: [], createdAt: '2027-03-01T08:00:00.000Z', ...more });

/** A little world to play in: do things, settle, look. */
class Play {
  data: AppData = emptyData();
  constructor(public today = D) {
    this.data.game[`game/start/${today}`] = true;
  }
  get input(): GameInput {
    return { today: this.today, tasks: this.data.tasks, status: this.data.status, lists: this.data.lists, moods: this.data.moods, game: this.data.game };
  }
  private apply(changes: Record<string, unknown>) {
    for (const [k, v] of Object.entries(changes)) if (v === null) delete this.data.game[k]; else this.data.game[k] = v;
  }
  settle() {
    this.apply(settle(this.input));
    expect(settle(this.input)).toEqual({}); // settling twice changes nothing
    return this;
  }
  do(a: Action) {
    this.apply(act(this.input, a));
    return this.settle();
  }
  add(...tasks: PlanTask[]) {
    this.data.tasks.push(...tasks);
    return tasks[0];
  }
  tick(t: { id: string }, day = this.today) {
    (this.data.status[day] ??= {})[t.id] = 'done';
    return this.settle();
  }
  untick(t: { id: string }, day = this.today) {
    delete this.data.status[day][t.id];
    return this.settle();
  }
  claude(key: string, value: unknown) {
    this.data.game[key] = value;
    return this.settle();
  }
  get view() {
    return view(this.input);
  }
  get points() {
    return this.view.today.points;
  }
}

describe('the price list', () => {
  const worth = (title: string, minutes: number) => pointsAt(match(title)!, minutes);
  it('has the prices from the rule book', () => {
    expect(worth('Brush your teeth', 3)).toBe(1);
    expect(worth('Sit quietly', 30)).toBe(2);
    expect(worth('Exercise', 30)).toBe(5);
    expect(worth('Study physics', 45)).toBe(6);
    expect(worth('Call the bank', 5)).toBe(4);
    expect(worth('Sit an exam', 180)).toBe(10);
  });
  it('is about effort, not time', () => {
    expect(worth('Exercise', 30)).toBeGreaterThan(worth('Sit quietly', 30));
    expect(worth('Gym', 90)).toBeGreaterThan(worth('Gym', 45));
    expect(worth('Pay a bill', 60)).toBe(worth('Pay a bill', 5));
  });
  it('is well formed', () => {
    expect(KINDS.length).toBeGreaterThan(200);
    expect(new Set(KINDS.map((k) => k.id)).size).toBe(KINDS.length);
    for (const k of KINDS) {
      expect(k.points, k.id).toBeGreaterThanOrEqual(1);
      expect(k.points, k.id).toBeLessThanOrEqual(10);
      expect(k.phrases.length, k.id).toBeGreaterThan(0);
      expect(k.why.length, k.id).toBeGreaterThan(3);
      expect(match(k.name)?.id, k.name).toBe(k.id);
    }
  });
  it('finds what a title is about', () => {
    const want: Record<string, string> = {
      'Finish my essay on torts': 'essay', 'Submit essay': 'handin', 'Read chapter 4 of contract law': 'textbook', 'Read for 30 min': 'readbook', 'Moot court': 'mootday', 'Moot court memorial': 'memorial', 'Prepare moot arguments': 'mootprep',
      'Call mom': 'callfamily', 'Call Rahul': 'call', 'Email Professor Rao about the deadline': 'hardemail', 'Leg day': 'gym', 'Walk the dog': 'dogwalk', 'Evening walk': 'walk', 'Clean my room': 'cleanroom', 'Fold laundry': 'fold', 'Do laundry': 'laundry',
      'Book a dentist appointment': 'appointment', 'Dentist appointment': 'dentist', 'Wake up': 'wakeup', 'Take meds': 'meds', 'Work on Orbit app': 'code', 'Meet friends for coffee': 'friends', 'Family law notes': 'notes', 'Pick up medicines': 'pharmacy',
    };
    for (const [title, id] of Object.entries(want)) expect(match(title)?.id, title).toBe(id);
    expect(match('Fizzbuzz thing')).toBeUndefined();
    expect(match('')).toBeUndefined();
  });
  it('takes on somebody’s own prices and kinds', () => {
    const mine = listFor({ still: { p: 5, why: 'Stillness is hard for you' }, orbit: { name: 'Work on Orbit', words: ['orbit app'], m: 60, p: 4, why: 'Fun' }, bad: { p: 99 } });
    expect(match('Sit quietly', mine)?.points).toBe(5);
    expect(match('Work on Orbit app', mine)?.id).toBe('orbit');
    expect(match('Work on Orbit app')?.id).toBe('code');
  });
  it('knows the same thing written differently', () => {
    expect(sameAs('Drink water 💧')).toBe(sameAs('drink water'));
    expect(sameAs('Study torts')).not.toBe(sameAs('Study contracts'));
  });
});

describe('a day', () => {
  it('pays for what’s ticked, and two for getting started', () => {
    const p = new Play();
    const gym = p.add(task('Gym', 60));
    expect(p.settle().points).toBe(0);
    expect(p.tick(gym).points).toBe(9);
    expect(p.untick(gym).points).toBe(0);
    expect(Object.keys(p.data.game).filter((k) => k.startsWith('earn/'))).toEqual([]);
  });
  it('pays half for the same thing again', () => {
    const p = new Play();
    const [a, b, c] = [task('Study torts', 45), task('Study torts', 45), task('Study contracts', 45)];
    p.add(a, b, c);
    p.tick(a).tick(b);
    expect(p.points).toBe(2 + 6 + 3);
    expect(p.tick(c).points).toBe(2 + 6 + 3 + 6);
  });
  it('counts finished to-dos on the day they were finished', () => {
    const p = new Play();
    p.data.lists[0].items.push({ id: 'I', title: 'Pay a bill', emoji: '💡', priority: 'none', done: true, doneAt: new Date(2027, 2, 10, 12).toISOString(), createdAt: '2027-03-01T08:00:00.000Z' });
    expect(p.settle().points).toBe(4);
    p.data.lists[0].items = []; // clearing finished items doesn't take the points back
    expect(p.settle().points).toBe(4);
  });
  it('ignores what was done before the game started', () => {
    const p = new Play();
    const t = p.add(task('Gym', 60, { date: '2027-03-01' }));
    expect(p.tick(t, '2027-03-01').points).toBe(0);
    expect(p.view.level.n).toBe(0);
  });
  it('makes up for a rough price that was too low, and never takes anything back', () => {
    const p = new Play();
    const odd = p.add(task('Fizzbuzz thing', 30));
    p.tick(odd);
    expect(p.view.prices[odd.id]).toMatchObject({ rough: true, p: 4 });
    expect(p.points).toBe(6);
    p.claude(`price/${odd.id}`, { p: 7, by: 'claude', why: 'Harder than it sounds', t: sameAs(odd.title), m: 30 });
    expect(p.points).toBe(9);
    p.claude(`price/${odd.id}`, { p: 2, by: 'claude', why: 'Easy after all', t: sameAs(odd.title), m: 30 });
    expect(p.points).toBe(9);
  });
  it('drops a price when the task turns into something else', () => {
    const p = new Play();
    const t = p.add(task('Fizzbuzz thing', 30));
    p.claude(`price/${t.id}`, { p: 9, by: 'claude', why: '', t: sameAs(t.title), m: 30 });
    expect(p.view.prices[t.id].p).toBe(9);
    t.title = 'Brush teeth';
    expect(p.view.prices[t.id]).toMatchObject({ p: 1, by: 'list' });
  });
  it('learns from “harder than that”', () => {
    const p = new Play();
    const a = p.add(task('Sit quietly', 30));
    p.tick(a).do({ do: 'felt', day: D, id: a.id, v: 1 });
    expect(p.points).toBe(2 + 3);
    p.do({ do: 'felt', day: D, id: a.id, v: 1 }); // once is enough
    expect(p.points).toBe(2 + 3);
    const next = p.add(task('Sit quietly', 30, { date: plusDays(D, 1) }));
    expect(p.view.prices[next.id].p).toBe(3);
  });
  it('pays for stopping early, and the rest when it’s finished', () => {
    const p = new Play();
    const t = p.add(task('Write an essay', 60));
    p.do({ do: 'part', day: D, id: t.id, share: 0.5, said: 'wrote the intro' });
    expect(p.points).toBe(2 + 4);
    expect(p.view.paid[`${D}|${t.id}`]).toMatchObject({ part: 0.5 });
    expect(p.tick(t).points).toBe(2 + 7);
  });
  it('makes something that keeps moving worth a point more', () => {
    const p = new Play();
    const t = p.add(task('Call the bank', 10));
    expect(p.view.prices[t.id].p).toBe(4);
    for (let i = 0; i < 3; i++) p.do({ do: 'moved', id: t.id });
    expect(p.view.prices[t.id].p).toBe(5);
  });
});

describe('the bar', () => {
  it('starts low, and the first probe comes on day one', () => {
    const p = new Play();
    const t = p.add(task('Study', 45));
    expect(p.view.today.bar).toBe(6);
    p.tick(t);
    expect(p.view.level.n).toBeGreaterThanOrEqual(1);
    expect(p.view.probes[0]).toBe('L1');
  });
  it('listens to Claude, but stays within reach', () => {
    const p = new Play();
    p.claude(`bar/${D}`, { p: 500, why: 'Push!' });
    expect(p.view.today).toMatchObject({ bar: 9, mode: 'push', by: 'claude', why: 'Push!' }); // a third above a fair day
    p.claude(`bar/${D}`, { p: 0.1 });
    expect(p.view.today).toMatchObject({ bar: 3, mode: 'rough' });
  });
  it('never pushes three days in a row', () => {
    const p = new Play();
    for (let i = 0; i < 3; i++) p.data.game[`bar/${plusDays(D, i)}`] = { p: 500 };
    p.today = plusDays(D, 2);
    expect(p.view.days.map((d) => d.mode)).toEqual(['push', 'push', 'normal']);
  });
  it('comes down by a third when it’s too much', () => {
    const p = new Play();
    p.do({ do: 'cut', day: D });
    expect(p.view.today).toMatchObject({ bar: 4, cut: true });
  });
  it('drops after a low mood when Claude hasn’t set one', () => {
    const p = new Play(plusDays(D, -1));
    p.data.moods[plusDays(D, -1)] = { mood: 0, wentWell: '', tomorrow: '', updatedAt: '2027-03-09T20:00:00.000Z' };
    const usual = new Play(plusDays(D, -1));
    p.today = usual.today = D;
    expect(p.view.today.bar).toBeLessThan(usual.view.today.bar);
  });
  it('counts a big day as a day and a half, with a light one after', () => {
    const p = new Play();
    const moot = p.add(task('Moot court', 480));
    p.tick(moot);
    expect(p.view.today).toMatchObject({ big: true, gain: 1.5 });
    p.today = plusDays(D, 1);
    expect(p.view.today).toMatchObject({ mode: 'rough', big: false });
  });
  it('doesn’t call a workday or a short thing a big day', () => {
    const p = new Play();
    const work = p.add(task('Internship', 480, { repeatDays: [2, 3, 4, 5, 6], date: undefined }));
    const short = p.add(task('Moot court', 60));
    p.tick(work).tick(short);
    p.claude(`price/${work.id}`, { p: 10, by: 'claude', big: true });
    p.claude(`price/${short.id}`, { p: 8, by: 'claude', big: true });
    expect(p.view.today.big).toBe(false);
    expect(p.view.prices[short.id].couldFill).toBe(true);
  });
});

describe('levels and probes', () => {
  it('takes half a day, one, two, three, and then five', () => {
    expect([0.4, 0.5, 1.5, 3.5, 6.5, 11.5, 16.5].map(levelFor)).toEqual([0, 1, 2, 3, 4, 5, 6]);
    expect(reachedAt(6)).toBe(16.5);
  });
  it('keeps a level once it’s reached', () => {
    const p = new Play();
    const t = p.add(task('Study', 45));
    p.tick(t);
    const level = p.view.level.n;
    expect(level).toBeGreaterThan(0);
    p.untick(t);
    expect(p.view.level.n).toBe(level);
  });
  it('sends each probe once, and remembers the week', () => {
    const p = new Play();
    const t = p.add(task('Hand in the physics report', 60));
    p.tick(t).do({ do: 'goal', id: 'G', goal: { title: 'Finish my degree', kind: 'planet', made: D, word: 'Finish my degree#1' } });
    expect(p.view.probes).toContain('L1');
    const find = { k: 'comet', d: [0, 0.5, 0.8], s: 7, a: 0, p: 'sky', z: -1 };
    p.do({ do: 'send', probe: 'L1', goal: 'G', find, day: D, at: 1 }).do({ do: 'send', probe: 'L1', goal: 'G', find, day: D, at: 2 });
    expect(p.view.probes).not.toContain('L1');
    expect(p.view.planets[0].finds).toEqual([{ ...find, n: 1, at: 1, day: D, from: 'Hand in the physics report' }]);
    p.data.game['level/2'] = D;
    p.do({ do: 'send', probe: 'L2', goal: 'G', find: { ...find, d: [1, 0, 0] }, day: D, at: 3 });
    expect(p.view.planets[0].finds).toMatchObject([{ k: 'comet', n: 2, d: [0, 0.5, 0.8] }]);
  });
});

describe('goals', () => {
  const planet = (p: Play, more = {}) => p.do({ do: 'goal', id: 'G', goal: { title: 'Finish my degree', emoji: '🎓', kind: 'planet', measure: 'finish', made: p.today, word: 'Finish my degree#1', ...more } });
  const workOn = (p: Play, days: number, goal = 'G') => {
    for (let i = 0; i < days; i++) {
      const t = p.add(task('Study', 60, { date: p.today }));
      p.data.game[`link/${t.id}`] = goal;
      p.tick(t);
      p.today = plusDays(p.today, 1);
    }
    return p.settle();
  };
  it('grows from days of work first, and then from how far the goal is', () => {
    const p = new Play();
    planet(p);
    const stage = () => p.view.planets[0].stage;
    expect(stage()).toBe(1);
    expect(p.view.planets[0].next).toBe('2 more days of work');
    expect(workOn(p, 2).view.planets[0]).toMatchObject({ stage: 2, worked: 2, hours: 2, secret: true });
    workOn(p, 3);
    expect(stage()).toBe(3);
    workOn(p, 5);
    expect(p.view.planets[0]).toMatchObject({ stage: 4, secret: false, world: worldOf('Finish my degree#1').world });
    p.claude('far/G', { done: 46, by: 'claude', day: p.today, why: 'Two exams passed' });
    expect(p.view.planets[0]).toMatchObject({ stage: 6, progress: 46, judged: { by: 'claude', why: 'Two exams passed' } });
    p.claude('far/G', { done: 20, by: 'claude', day: p.today, why: 'The thesis got bigger' });
    expect(p.view.planets[0]).toMatchObject({ stage: 6, progress: 20 }); // it never shrinks
  });
  it('is as far as its moons are, by their share', () => {
    const p = new Play();
    planet(p);
    p.do({ do: 'goal', id: 'M1', goal: { title: 'Exams', kind: 'moon', of: 'G', share: 40, made: D } }).do({ do: 'goal', id: 'M2', goal: { title: 'Thesis', kind: 'moon', of: 'G', share: 60, made: D } });
    p.do({ do: 'far', goal: 'M2', done: 50, by: 'you', day: D });
    expect(p.view.planets[0].progress).toBe(30);
    p.do({ do: 'end', id: 'M1', how: 'done', day: D });
    expect(p.view.planets[0].progress).toBe(70);
    expect(p.view.probes).toContain('MM1');
    expect(p.view.news.map((x) => x.key)).toContain('end/M1');
  });
  it('says what’s left at your real speed', () => {
    const p = new Play();
    planet(p, { due: '2027-04-01' });
    workOn(p, 14);
    p.claude('far/G', { done: 25, by: 'claude', day: p.today });
    const g = p.view.planets[0];
    expect(g.left).toBe(40); // 14 hours for a quarter leaves about 42
    expect(g.from! < g.to!).toBe(true);
    expect(g.from! > p.today).toBe(true);
    expect(g.late).toBe(true);
  });
  it('counts, and keeps good weeks', () => {
    const p = new Play();
    planet(p, { measure: 'count', target: 12, unit: 'books' });
    for (const id of ['a', 'b', 'c']) p.do({ do: 'tally', goal: 'G', id, day: D });
    expect(p.view.planets[0]).toMatchObject({ count: 3, target: 12, progress: 25, unit: 'books' });
    p.do({ do: 'untally', goal: 'G' });
    expect(p.view.planets[0].count).toBe(2);
    const q = new Play('2027-03-08'); // a Monday
    planet(q, { measure: 'habit', target: 4, per: 3 });
    expect(workOn(q, 3).view.planets[0]).toMatchObject({ count: 1, target: 4, progress: 25 });
  });
  it('goes quiet after a week, but not on a break', () => {
    const p = new Play();
    planet(p);
    workOn(p, 1);
    p.today = plusDays(D, 6);
    expect(p.view.planets[0].quiet).toBe(false);
    p.today = plusDays(D, 7);
    expect(p.view.planets[0].quiet).toBe(true);
    p.data.game[`rest/${plusDays(D, 2)}`] = { to: plusDays(D, 5) };
    expect(p.view.planets[0].quiet).toBe(false);
    delete p.data.game[`rest/${plusDays(D, 2)}`];
    workOn(p, 1);
    expect(p.view.planets[0].quiet).toBe(false);
  });
  it('gives half a good day for a short goal, and lets a missed one fly by', () => {
    const p = new Play('2027-03-08');
    p.do({ do: 'goal', id: 'C', goal: { title: 'Study three evenings', kind: 'comet', target: 3, made: p.today } });
    p.do({ do: 'goal', id: 'E', goal: { title: 'Swim twice', kind: 'comet', target: 2, made: p.today } });
    workOn(p, 3, 'C');
    expect(p.view.comets.find((c) => c.id === 'C')).toMatchObject({ state: 'done', count: 3 });
    p.today = '2027-03-15';
    p.settle();
    expect(p.view.comets.find((c) => c.id === 'E')).toMatchObject({ state: 'flown' });
  });
  it('gives three probes for a finished planet, and sleeping loses nothing', () => {
    const p = new Play();
    planet(p);
    p.do({ do: 'end', id: 'G', how: 'done', day: D });
    expect(p.view.planets[0]).toMatchObject({ state: 'done', stage: 8, grown: 100, progress: 100 });
    expect(p.view.probes.filter((x) => x.startsWith('PG-')).length).toBe(3);
    p.do({ do: 'wake', id: 'G', day: D });
    expect(p.view.planets[0].state).toBe('on');
    p.do({ do: 'end', id: 'G', how: 'asleep', day: D });
    expect(p.view.planets[0]).toMatchObject({ state: 'asleep', quiet: false });
  });
  it('suggests the goal a task belongs to', () => {
    const p = new Play();
    planet(p);
    p.do({ do: 'goal', id: 'M', goal: { title: 'Contracts memorial', kind: 'moon', of: 'G', made: D } });
    const t = p.add(task('Read torts', 30));
    p.do({ do: 'link', task: t.id, goal: 'G' });
    expect(suggestGoal(p.input, 'Read torts')).toBe('G');
    expect(suggestGoal(p.input, 'Draft the memorial')).toBe('M');
    expect(suggestGoal(p.input, 'Buy milk')).toBeUndefined();
    // A word like "read" says little when another goal's own word is there too.
    p.do({ do: 'goal', id: 'B', goal: { title: 'Read 12 books', kind: 'moon', made: D } });
    p.do({ do: 'goal', id: 'T', goal: { title: 'Write my thesis', kind: 'moon', of: 'G', made: D } });
    expect(suggestGoal(p.input, 'Read a paper for my thesis')).toBe('T');
    expect(suggestGoal(p.input, 'Read before bed')).toBe('B');
  });
});

describe('the check-in', () => {
  it('stays until the next evening, with what happened to its ideas', () => {
    const p = new Play();
    p.claude(`note/${D}`, { text: 'Five of seven done.', ideas: [{ id: 'a', say: 'Bank call after breakfast' }, { id: 'b', say: 'One page only' }, { say: 'no id' }] });
    p.do({ do: 'idea', day: D, id: 'b', v: 'skipped' });
    expect(p.view.checkIn).toMatchObject({ text: 'Five of seven done.', ideas: [{ id: 'a' }, { id: 'b', state: 'skipped' }] });
    p.today = plusDays(D, 1);
    expect(p.view.checkIn).toBeDefined();
    p.today = plusDays(D, 2);
    expect(p.view.checkIn).toBeUndefined();
  });
  it('offers a challenge that pays once', () => {
    const p = new Play();
    p.claude(`bar/${D}`, { p: 8, challenge: { say: 'Finish the results before 4', p: 3 } });
    p.do({ do: 'challenge', day: D, done: true });
    expect(p.view.today.challenge).toMatchObject({ p: 3, done: true });
    expect(p.points).toBe(5);
    p.do({ do: 'challenge', day: D, done: false });
    expect(p.points).toBe(0);
  });
});

describe('on two devices', () => {
  const file = (s: ReturnType<typeof newState>, now: number): SyncDeviceFile => ownFile(s, s.deviceId, 'test', now);
  it('comes to the same game on both, in any order', () => {
    const a = new Play();
    const b = new Play();
    const [sa, sb] = [newState('a'), newState('b')];
    const [x, y] = [task('Gym', 60), task('Essay', 60)];
    a.data.tasks.push(x);
    b.data.tasks.push(y);
    let now = 1_000;
    const sync = (p: Play, s: typeof sa, others: SyncDeviceFile[]) => {
      p.data = cycle(p.data, s, others, (now += 1000));
      p.settle();
      p.data = cycle(p.data, s, others, (now += 1000));
    };
    a.tick(x);
    b.tick(y);
    b.do({ do: 'goal', id: 'G', goal: { title: 'Get fit', kind: 'planet', made: D, word: 'w' } });
    for (let i = 0; i < 3; i++) {
      sync(a, sa, [file(sb, now)]);
      sync(b, sb, [file(sa, now)]);
    }
    expect(same(a.data.game, b.data.game)).toBe(true);
    expect(a.points).toBe(2 + 7 + 7);
    expect(a.view.planets.length).toBe(1);
    a.untick(x);
    sync(a, sa, [file(sb, now)]);
    sync(b, sb, [file(sa, now)]);
    expect(b.points).toBe(2 + 7);
  });
  it('leaves the game’s records alone in an app that doesn’t know them', () => {
    // What a released Orbit does: it drops the kinds it doesn't know, and never says they were deleted.
    const p = new Play();
    p.do({ do: 'goal', id: 'G', goal: { title: 'Get fit', kind: 'planet', made: D, word: 'w' } });
    const sa = newState('a');
    p.data = cycle(p.data, sa, [], 1000);
    const all = merged([file(sa, 1000)], emptyData());
    expect(all.data.game['goal/G']).toBeDefined();
    const saved = decodeAppData(JSON.parse(JSON.stringify(p.data)), D);
    expect(same(saved.game, p.data.game)).toBe(true);
  });
});

it('weeks start on Monday', () => {
  expect(weekOf('2027-03-14')).toBe('2027-03-08');
  expect(weekOf('2027-03-08')).toBe('2027-03-08');
});

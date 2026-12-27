// The game inside the app: the store keeps its records in step with what's done, moved, copied and accepted.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { FAKE_KEY, FakeGemini } from './fakeGemini';

const files = new Map<string, string>();
vi.mock('../src/bridge', () => ({
  isTauri: false,
  readFile: async (n: string) => files.get(n) ?? null,
  writeFile: async (n: string, t: string) => void files.set(n, t),
  removeFile: async (n: string) => void files.delete(n),
}));
const { AppStore } = await import('../src/model/store');
const { emptyData, newId } = await import('../src/model/types');
const { addDays, dayKey, minuteOfDay } = await import('../src/model/day');
const { draftForDay, draftFromItem, draftFromTask, draftToTask, saveDraft } = await import('../src/model/draft');
const { askWhy, leftovers } = await import('../src/model/leftovers');
const { currentStreak } = await import('../src/model/streaks');
const { evenShares, GeminiClient } = await import('../src/model/gemini');
const { nightSheet, barsFor } = await import('../src/game/sheet');
const { breaks } = await import('../src/game/rules');

const at = (n: number) => dayKey(addDays(new Date(), n));
const today = at(0);
let store: InstanceType<typeof AppStore>;
const add = (title: string, minutes: number, more: Partial<ReturnType<typeof draftForDay>> = {}) => {
  store.addTask(draftToTask({ ...draftForDay(today), title, minutes, ...more }));
  return store.data.tasks[store.data.tasks.length - 1];
};
beforeEach(() => {
  store = new AppStore();
  store.replace({ ...emptyData(), onboarded: true });
});
const paid = (id: string, day = today) => store.game.paid[`${day}|${id}`];

describe('points in the app', () => {
  it('pays when something is ticked, and takes it back when that was a mistake', () => {
    const run = add('Exercise', 30);
    expect(store.toggleDone(run, today)).toBe(true);
    // Five for the task, and two for the first thing of the day.
    expect([paid(run.id)?.p, store.game.today.points]).toEqual([5, 7]);
    const earned = store.data.game[`earn/${today}|${run.id}`] as { t: number };
    expect(Math.abs(earned.t - minuteOfDay(new Date()))).toBeLessThanOrEqual(1);
    store.toggleDone(run, today);
    expect([paid(run.id), store.game.today.points]).toEqual([undefined, 0]);
  });

  it('pays for things on a list too', () => {
    const list = store.data.lists[0].id;
    store.putItem({ id: newId(), title: 'Call the bank', emoji: '🏦', priority: 'none', done: false, createdAt: new Date().toISOString() }, list);
    const item = store.data.lists[0].items[0];
    store.toggleItem(item.id, list);
    expect([paid(item.id)?.p, store.game.today.points]).toEqual([4, 6]);
  });

  it('keeps a price and a goal when something moves or is copied', () => {
    store.saveGoals([{ id: 'G', goal: { title: 'Get fit', emoji: '🏃', kind: 'planet', measure: 'finish', made: today, word: 'Get fit#1' } }]);
    const run = add('Zumba in the garage', 30);
    store.setGoal(run.id, 'G');
    store.play({ do: 'price', id: run.id, p: 6, by: 'you', why: 'Loud' });
    const same = (id: string) => [store.game.prices[id]?.p, store.game.prices[id]?.by, store.goalOf(id)];
    expect(same(run.id)).toEqual([6, 'you', 'G']);
    // To a list, and back onto a day.
    const list = store.addList('Later', '🗂️');
    store.moveToList(run, today, list);
    const item = store.data.lists.find((l) => l.id === list)!.items[0];
    expect(same(item.id)).toEqual([6, 'you', 'G']);
    const back = saveDraft({ ...draftFromItem(item, list), listId: undefined, day: at(1) }, store)!;
    expect(same(back.id)).toEqual([6, 'you', 'G']);
    // In the editor the goal only changes when somebody says so.
    saveDraft({ ...draftFromTask(back, at(1)), title: 'Zumba outside' }, store);
    expect(store.goalOf(back.id)).toBe('G');
    saveDraft({ ...draftFromTask(store.task(back.id)!, at(1)), goal: null }, store);
    expect(store.goalOf(back.id)).toBeUndefined();
  });

  it('counts how often something is put off', () => {
    const call = add('Call the bank', 10);
    store.moveTask(call, today, at(1));
    store.moveTask(store.task(call.id)!, at(1), at(2));
    store.moveTask(store.task(call.id)!, at(2), at(1)); // sooner isn't putting off
    expect(store.data.game[`moved/${call.id}`]).toBe(2);
  });

  it('counts real minutes for the task they went into', () => {
    const study = add('Study physics', 45);
    store.addFocus(20, { id: study.id, key: today });
    store.addFocus(10, { id: study.id, key: today });
    expect(store.data.game[`time/${today}|${study.id}`]).toBe(30);
  });

  it('forgets everything on request, and nothing else', () => {
    const run = add('Exercise', 30);
    store.toggleDone(run, today);
    store.saveGoals([{ id: 'G', goal: { title: 'Get fit', emoji: '🏃', kind: 'planet', measure: 'finish', made: today, word: 'Get fit#1' } }]);
    store.clearGame();
    expect([store.game.planets.length, store.data.tasks.length, store.statusOf(run, today)]).toEqual([0, 1, 'done']);
  });
});

describe('ideas from the check-in', () => {
  it('adds a task with its goal, steps and price', () => {
    store.saveGoals([{ id: 'G', goal: { title: 'Finish my degree', emoji: '🎓', kind: 'planet', measure: 'finish', made: today, word: 'Finish my degree#1' } }]);
    const said = store.takeIdea(today, { id: 'a', say: 'x', add: { title: 'Open the thesis', day: at(1), minutes: 10, start: 570, goal: 'G', p: 3, why: 'Starting is the hard part', steps: ['Open the file', 'Write one line'] } });
    const t = store.data.tasks[0];
    expect([said, t.date, t.startMinute, t.timeOfDay, t.subtasks.map((s) => s.title)]).toEqual(['Added to tomorrow', at(1), 570, 'morning', ['Open the file', 'Write one line']]);
    expect([store.goalOf(t.id), store.game.prices[t.id].p, store.game.prices[t.id].by, store.data.game[`idea/${today}|a`]]).toEqual(['G', 3, 'claude', 'taken']);
  });

  it('changes only the one day of a routine', () => {
    const walk = add('Walk', 20, { repeatDays: [1, 2, 3, 4, 5, 6, 7] });
    store.takeIdea(today, { id: 'b', say: 'x', change: { task: walk.id, day: at(1), minutes: 5 } });
    const [routine, once] = store.data.tasks;
    expect([routine.minutes, routine.excludedDates, once.minutes, once.date, once.repeatDays]).toEqual([20, [at(1)], 5, at(1), []]);
  });

  it('moves, untimes or drops a task, and says so when it is gone', () => {
    const call = add('Call the bank', 10, { startMinute: 600, timeOfDay: 'morning' });
    expect(store.takeIdea(today, { id: 'c', say: 'x', change: { task: call.id, to: at(1), start: null } })).toBe('Moved');
    expect([store.task(call.id)!.date, store.task(call.id)!.startMinute]).toEqual([at(1), undefined]);
    expect(store.takeIdea(today, { id: 'd', say: 'x', change: { task: call.id, day: at(1), drop: true } })).toBe('Skipped');
    expect(store.statusOf(store.task(call.id)!, at(1))).toBe('skipped');
    expect(store.takeIdea(today, { id: 'e', say: 'x', change: { task: 'nobody', to: at(1) } })).toBe('That task is gone already');
  });
});

describe('breaks and leftovers', () => {
  it('a break neither counts for a streak nor ends it', () => {
    const active = new Set([at(0), at(-4), at(-5)]);
    expect(currentStreak(active, new Date(), false)).toBe(1);
    const game = { [`rest/${at(-3)}`]: { to: at(-1) } };
    expect(currentStreak(active, new Date(), false, breaks(game))).toBe(3);
  });

  it('asks about one leftover a day, the one put off most', () => {
    const a = add('Post the letter', 10, { day: at(-1) });
    const b = add('Call the bank', 10, { day: at(-1) });
    add('Old thing', 10, { day: at(-3) });
    store.data.game[`moved/${b.id}`] = 2;
    const left = () => leftovers(store.data);
    expect(askWhy(left(), store.data.game)?.task.id).toBe(b.id);
    store.play({ do: 'block', day: at(-1), id: b.id, v: 'no energy' });
    expect(askWhy(left(), store.data.game)).toBeUndefined();
    expect(a.title).toBe('Post the letter');
    const sheet = nightSheet({ ...store.gameInput(), subtaskDone: {}, focusMinutes: {} } as never);
    expect(sheet).toMatch(/In the way lately: Call the bank \(.*\): no energy/);
  });
});

describe('the day sheet for Claude', () => {
  it('says what was done, what wasn’t, how it felt, and which tasks still need a price', () => {
    store.saveGoals([{ id: 'G', goal: { title: 'Finish my degree', emoji: '🎓', kind: 'planet', measure: 'finish', made: today, word: 'Finish my degree#1' } }]);
    const study = add('Study physics', 45);
    const odd = add('Recalibrate the telescope', 40, { day: at(1) });
    add('Call the bank', 10);
    store.setGoal(study.id, 'G');
    store.toggleDone(study, today);
    store.play({ do: 'felt', day: today, id: study.id, v: 1 });
    const text = nightSheet({ ...store.gameInput(), subtaskDone: {}, focusMinutes: { [today]: 25 } } as never);
    for (const part of ['DAY SHEET', 'Study physics', 'for "Finish my degree"', 'felt harder', 'Not done:', 'Call the bank', 'Recalibrate the telescope', 'Focus timer: 25 min']) expect(text).toContain(part);
    expect(text).toContain(`[${odd.id.slice(0, 6)}] Recalibrate the telescope`);
    // Short enough for a nightly run.
    expect(text.length).toBeLessThan(4000);
    const bars = barsFor(store.gameInput(), at(1));
    expect(bars.low).toBeLessThanOrEqual(bars.fair);
    expect(bars.high).toBeLessThanOrEqual(Math.ceil(bars.fair * 4 / 3));
  });
});

describe('Gemini’s part of the game', () => {
  const google = new FakeGemini();
  const gemini = new GeminiClient(FAKE_KEY, google.fetch);
  it('gives rough prices, one for each task it was asked about', async () => {
    google.says = JSON.stringify({ prices: [{ i: 1, points: 4.4, why: ' Takes   patience ', whole: false }, { i: 2, points: 12, why: 'x' }, { i: 1, points: 9, why: 'again' }, { i: 3, points: 6, why: 'All day', whole: true }, { i: 7, points: 3 }] });
    const found = await gemini.prices([{ title: 'Fix the bike', minutes: 40 }, { title: 'B', minutes: 5 }, { title: 'Tournament', minutes: 480 }], 'Stillness is hard for him: 5');
    expect(found.map((p) => [p.i, p.points, p.why, !!p.whole])).toEqual([[0, 4, 'Takes patience', false], [2, 6, 'All day', true]]);
    const sent = JSON.stringify(google.asked[google.asked.length - 1]);
    expect(sent).toContain('1. Fix the bike (40 minutes)');
    expect(sent).toContain('Stillness is hard for him: 5');
  });
  it('drafts big steps that add up to the whole goal', async () => {
    google.says = JSON.stringify({ steps: [{ title: 'Pick a topic', share: 10 }, { title: 'Read ten papers', share: 30 }, { title: '', share: 5 }, { title: 'Write it', share: 80 }], first: 'Open the list of topics', emoji: '🎓' });
    const map = await gemini.goalSteps('Write my thesis', '2027-06-01');
    expect([map.steps.map((s) => s.title), map.steps.reduce((n, s) => n + s.share, 0), map.first, map.emoji]).toEqual([['Pick a topic', 'Read ten papers', 'Write it'], 100, 'Open the list of topics', '🎓']);
    expect(evenShares([{ title: 'a', share: 1 }, { title: 'b', share: 1 }, { title: 'c', share: 1 }]).reduce((n, s) => n + s.share, 0)).toBe(100);
  });
  it('never calls a part of something all of it', async () => {
    google.says = JSON.stringify({ share: 140 });
    expect(await gemini.share('Report', 60, 'all of it')).toBe(0.95);
    google.says = JSON.stringify({ nothing: 1 });
    await expect(gemini.share('Report', 60, 'hm')).rejects.toMatchObject({ kind: 'badReply' });
  });
});

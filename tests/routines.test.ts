// Routines and the milestone icons.
import { describe, expect, it } from 'vitest';
import { doneDays } from '../src/model/doneItems';
import { doneTitle, groupDay, isOpen, routineLine, routineState, splitDone, splitRoutine, toggleOpen } from '../src/model/routines';
import { decodeAppData, MILESTONES, newId, reachedMilestone, type PlanTask, type TaskStatus, type TimeOfDay } from '../src/model/types';
import { STREAK_ICONS } from '../src/ui/streakIcons';

const task = (title: string, timeOfDay: TimeOfDay, repeatDays: number[] = []): PlanTask => ({
  id: newId(), title, emoji: '✨', color: 0, minutes: 10, timeOfDay, repeatDays, startDate: '2026-12-01', excludedDates: [], notes: '', subtasks: [], createdAt: '2026-12-01T00:00:00.000Z',
});
const daily = [1, 2, 3, 4, 5, 6, 7];

describe('routines', () => {
  it('folds tasks that repeat, and leaves the rest where they can be seen', () => {
    const wake = task('Wake up', 'morning', daily);
    const gym = task('Gym', 'morning', [2, 5]);
    const meeting = task('Monday meeting', 'morning', [2]);
    const dentist = task('Dentist', 'morning');
    expect(splitRoutine([wake, meeting, gym, dentist])).toEqual({ routine: [wake, gym], rest: [meeting, dentist] });
    // One repeating task on its own is easier to read as itself.
    expect(splitRoutine([wake, dentist])).toEqual({ routine: [], rest: [wake, dentist] });
    // The same day twice is still one day.
    expect(splitRoutine([wake, task('Odd', 'morning', [2, 2])]).routine).toEqual([]);
  });

  it('groups a day by part of the day without losing or repeating a task', () => {
    const tasks = [task('A', 'evening', daily), task('B', 'morning', daily), task('C', 'morning', daily), task('D', 'evening', daily), task('E', 'afternoon', daily), task('F', 'anytime')];
    const { routines, rest } = groupDay(tasks);
    expect(routines.map((r) => [r.tod, r.tasks.map((t) => t.title)])).toEqual([['morning', ['B', 'C']], ['evening', ['A', 'D']]]);
    expect(rest.map((t) => t.title)).toEqual(['E', 'F']);
  });

  it('says how far along a routine is and what comes next', () => {
    const [a, b, c] = ['Wake up', 'Shower', 'Breakfast'].map((t) => task(t, 'morning', daily));
    const line = (status: Record<string, TaskStatus>, upNext?: string) => routineLine(routineState([a, b, c], (t) => status[t.id], upNext));
    expect(line({})).toBe('3 tasks · Next: Wake up');
    expect(line({}, c.id)).toBe('3 tasks · Next: Breakfast');
    expect(line({ [a.id]: 'done' })).toBe('1 of 3 done · Next: Shower');
    expect(line({ [a.id]: 'skipped' })).toBe('0 of 3 done · Next: Shower');
    expect(line({ [a.id]: 'done', [b.id]: 'done', [c.id]: 'done' })).toBe('All 3 done');
    expect(line({ [a.id]: 'done', [b.id]: 'skipped', [c.id]: 'done' })).toBe('2 done · 1 skipped');
  });

  it('moves what is finished to the end of the day', () => {
    const [wake, shower, eat] = ['Wake up', 'Shower', 'Breakfast'].map((t) => task(t, 'morning', daily));
    const [post, call, read] = [task('Post letter', 'morning'), task('Call mum', 'anytime'), task('Read', 'evening')];
    const all = [call, wake, shower, eat, post, read];
    const names = (list: PlanTask[]) => list.map((t) => t.title);
    const look = (status: Record<string, TaskStatus>, grouping = true, held: string[] = []) => {
      const { parts, done } = splitDone(all, (t) => status[t.id], grouping, (t) => held.includes(t.id));
      return { here: parts.map((p) => [...names(p.routineHere), ...names(p.rest)]), left: parts.map((p) => p.left), routines: done.routines.map((r) => [r.tod, names(r.tasks), r.total]), done: names(done.tasks), title: done.done + done.skipped ? doneTitle(done) : '' };
    };
    expect(look({})).toEqual({ here: [['Call mum'], ['Wake up', 'Shower', 'Breakfast', 'Post letter'], [], ['Read']], left: [1, 4, 0, 1], routines: [], done: [], title: '' });
    // Part of a routine: the rest of it stays, and still counts all of it.
    const some = { [wake.id]: 'done', [post.id]: 'done', [read.id]: 'skipped' } as Record<string, TaskStatus>;
    expect(look(some)).toEqual({ here: [['Call mum'], ['Shower', 'Breakfast'], [], []], left: [1, 2, 0, 0], routines: [['morning', ['Wake up'], 3]], done: ['Post letter', 'Read'], title: 'Done (2) · 1 skipped' });
    // Just ticked: it hasn't moved, but it no longer counts as left.
    expect(look(some, true, [post.id])).toMatchObject({ here: [['Call mum'], ['Shower', 'Breakfast', 'Post letter'], [], []], left: [1, 2, 0, 0], done: ['Read'], title: 'Done (1) · 1 skipped' });
    expect(look(some, false)).toMatchObject({ routines: [], done: ['Wake up', 'Post letter', 'Read'] });
    expect(look({ [read.id]: 'skipped' }).title).toBe('Skipped (1)');
  });

  it('sorts finished to-dos by the day they were finished', () => {
    const item = (title: string, doneAt?: string, done = true) => ({ id: newId(), title, emoji: '✨', priority: 'none' as const, done, doneAt, createdAt: '2026-12-01T00:00:00.000Z' });
    const at = (d: number, h: number) => new Date(2026, 11, d, h).toISOString();
    const days = doneDays([item('a', at(20, 9)), item('open', undefined, false), item('b', at(22, 8)), item('c', at(22, 23)), item('old')]);
    expect(days.map((d) => [d.key, d.items.map((i) => i.title)])).toEqual([['2026-12-22', ['c', 'b']], ['2026-12-20', ['a']], ['', ['old']]]);
    expect(days[2].title).toBe('Earlier');
  });

  it('remembers which ones are open', () => {
    let open = toggleOpen('', 'morning');
    open = toggleOpen(open, 'week');
    expect([isOpen(open, 'morning'), isOpen(open, 'evening'), isOpen(open, 'week')]).toEqual([true, false, true]);
    expect(toggleOpen(open, 'morning')).toBe('week');
    expect(toggleOpen('week', 'week', true)).toBe('week');
  });

  it('is on for data saved by an older Orbit', () => {
    const old = decodeAppData({ onboarded: true, settings: { showCompleted: false } }, '2026-12-22');
    expect(old.settings).toMatchObject({ showCompleted: false, groupRoutines: true, openRoutines: '' });
  });
});

describe('milestone icons', () => {
  it('takes the colour of the furthest milestone, even after a streak ends', () => {
    expect(reachedMilestone([], 0)).toBeUndefined();
    expect(reachedMilestone([], 4)?.name).toBe('Ember');
    expect(reachedMilestone([1, 3, 7], 0)?.name).toBe('Moonrise');
    expect(new Set(MILESTONES.map((m) => STREAK_ICONS[m.palette].night)).size).toBe(8);
    expect(new Set(MILESTONES.map((m) => STREAK_ICONS[m.palette].day)).size).toBe(8);
  });

  it('draws every icon at any size and moment with real numbers', () => {
    const bad: string[] = [];
    let name = '';
    let depth = 0;
    const gradient = { addColorStop: (o: number, c: string) => void ((o >= 0 && o <= 1 && !/NaN|undefined|Infinity/.test(c)) || bad.push(`${name} stop ${o} ${c}`)) };
    const context: unknown = new Proxy({} as Record<string, unknown>, {
      get: (own, key: string) => own[key] ?? ((...args: unknown[]) => {
        if (args.some((v) => typeof v === 'number' && !Number.isFinite(v))) bad.push(`${name} ${key}(${args.join()})`);
        if (key === 'arc' && (args[2] as number) < 0) bad.push(`${name} arc radius ${args[2]}`);
        if (key === 'ellipse' && ((args[2] as number) < 0 || (args[3] as number) < 0)) bad.push(`${name} ellipse radius`);
        if (key === 'createRadialGradient' && ((args[2] as number) < 0 || (args[5] as number) < 0)) bad.push(`${name} gradient radius`);
        if (key === 'save') depth++;
        if (key === 'restore') depth--;
        return gradient;
      }),
      set: (own, key: string, value) => {
        if (value === undefined || (typeof value === 'number' && !Number.isFinite(value)) || (typeof value === 'string' && /NaN|undefined/.test(value))) bad.push(`${name} ${key}=${value}`);
        own[key] = value;
        return true;
      },
    });
    (globalThis as Record<string, unknown>).document = { createElement: () => ({ getContext: () => context }) };
    for (const m of MILESTONES) {
      const icon = STREAK_ICONS[m.palette];
      for (const px of [0.004, 0.05]) {
        for (let i = 0; i < 160; i++) {
          name = `${m.name} at ${i}`;
          icon.draw(context as CanvasRenderingContext2D, 1000 + i * 0.37, i * 0.05, px);
          icon.draw(context as CanvasRenderingContext2D, i * 0.21, 40 + i, px);
        }
      }
    }
    delete (globalThis as Record<string, unknown>).document;
    expect(bad.slice(0, 5)).toEqual([]);
    expect(depth).toBe(0);
  });
});

import { describe, expect, it } from 'vitest';
import { drop, placed, taskOrder } from '../src/model/arrange';
import { carriedTo, leftovers } from '../src/model/leftovers';
import { cleanTags, decodeItem, decodeTask, encodeItem, encodeTask, type PlanTask } from '../src/model/types';

// The same cases as "arrange" in Tests/LogicTests/main.swift, so a drop lands in the same place on both.
let n = 0;
const task = (title: string, more: Partial<PlanTask> = {}): PlanTask => ({
  id: `00000000-0000-4000-8000-${String(++n).padStart(12, '0')}`, title, emoji: '✨', color: 0, minutes: 30, timeOfDay: 'morning', repeatDays: [], date: '2026-12-22', startDate: '2026-12-22',
  excludedDates: [], notes: '', subtasks: [], createdAt: new Date(Date.UTC(2026, 11, 1, 0, n)).toISOString(), ...more,
});
const at = (title: string, startMinute: number, minutes = 30) => task(title, { startMinute, minutes });
const order = (...tasks: PlanTask[]) => [...tasks].sort(taskOrder).map((t) => t.title).join(' ');

describe('arrange', () => {
  it('keeps the old order until something is moved', () => {
    const [a, b, c, d] = [task('a'), at('b', 540), task('c'), at('d', 480)];
    expect(order(a, b, c, d)).toBe('d b a c');
  });
  it('puts a free task between two others, and it stays there', () => {
    const [nine, ten, free] = [at('nine', 540), at('ten', 600), task('free')];
    const spot = drop(free, 'morning', [nine], [ten]);
    expect(spot).toEqual({ timeOfDay: 'morning', order: 570 });
    const moved = placed(free, spot);
    expect(order(nine, ten, moved)).toBe('nine free ten');
    expect(order(nine, ten, moved, at('early', 480))).toBe('early nine free ten');
  });
  it('goes first and last', () => {
    const [a, b, c] = [task('a'), task('b'), task('c')];
    expect(order(a, b, placed(c, drop(c, 'morning', [], [a, b])))).toBe('c a b');
    expect(order(b, c, placed(a, drop(a, 'morning', [b, c], [])))).toBe('b c a');
  });
  it('reorders free tasks again and again', () => {
    let list = [task('a'), task('b'), task('c'), task('d')];
    for (let i = 0; i < 24; i++) {
      const last = list[3];
      const spot = drop(last, 'morning', [list[0]], [list[1], list[2]]);
      list = [...list.slice(0, 3), placed(last, spot)].sort(taskOrder);
      expect(list[1].title).toBe(last.title);
    }
  });
  it('a timed task keeps its time where that fits', () => {
    const [eight, ten, nine] = [at('8', 480), at('10', 600), at('9', 540)];
    expect(drop(nine, 'morning', [eight], [ten])).toEqual({ timeOfDay: 'morning', startMinute: 540 });
  });
  it('a timed task takes the time after the one above it', () => {
    const [eight, ten, late] = [at('8', 480), at('10', 600), at('11', 660)];
    expect(drop(late, 'morning', [eight], [ten])).toEqual({ timeOfDay: 'morning', startMinute: 510 });
  });
  it('fits into a gap that is too small', () => {
    const [a, b, c] = [at('a', 480, 90), at('b', 500), at('c', 700)];
    expect(drop(c, 'morning', [a], [b])).toEqual({ timeOfDay: 'morning', startMinute: 490 });
  });
  it('ends before the first one', () => {
    expect(drop(at('b', 600, 20), 'morning', [], [at('a', 480)])).toEqual({ timeOfDay: 'morning', startMinute: 460 });
  });
  it('crosses into another part of the day', () => {
    const t = at('t', 540);
    expect(drop(t, 'evening', [], [])).toEqual({ timeOfDay: 'evening', startMinute: 1140 });
    expect(drop(t, 'evening', [at('dinner', 1140, 60)], [])).toEqual({ timeOfDay: 'evening', startMinute: 1200 });
    expect(drop(t, 'morning', [], [at('noon', 10)])).toEqual({ timeOfDay: 'morning', startMinute: 0 });
    expect(drop(t, 'afternoon', [at('lunch', 1000, 60)], [])).toEqual({ timeOfDay: 'afternoon', startMinute: 1019 });
  });
  it('loses its time in Anytime', () => {
    expect(drop(at('t', 540), 'anytime', [], [])).toEqual({ timeOfDay: 'anytime' });
  });
});

describe('leftovers', () => {
  const now = new Date(2026, 11, 22, 14, 0);
  const on = (title: string, date: string, more: Partial<PlanTask> = {}) => task(title, { date, startDate: date, ...more });
  const [a, b, c, d, e, f] = [on('yesterday', '2026-12-21'), on('done', '2026-12-20'), on('old', '2026-12-01'), on('today', '2026-12-22'), on('routine', '2026-12-10', { repeatDays: [1, 2], date: undefined }), on('two weeks', '2026-12-08')];
  const data = { tasks: [f, a, b, c, d, e], status: { '2026-12-20': { [b.id]: 'done' as const } } };
  it('finds what never got done, newest first, for two weeks', () => {
    expect(leftovers(data, now).map((l) => `${l.task.title} ${l.key}`)).toEqual(['yesterday 2026-12-21', 'two weeks 2026-12-08']);
  });
  it('drops a time that has gone by today', () => {
    const t = on('t', '2026-12-21', { startMinute: 600, order: 5 });
    expect(carriedTo(t, '2026-12-22', now)).toMatchObject({ date: '2026-12-22', timeOfDay: 'anytime' });
    expect(carriedTo(t, '2026-12-22', now).startMinute).toBeUndefined();
    expect(carriedTo(t, '2026-12-23', now).startMinute).toBe(600);
    expect(carriedTo({ ...t, startMinute: 900 }, '2026-12-22', now).startMinute).toBe(900);
  });
});

describe('new details', () => {
  it('leave a task from an older Orbit exactly as it was', () => {
    const old = encodeTask(task('plain'));
    expect(Object.keys(old)).not.toContain('tags');
    expect(encodeTask(decodeTask(old, '2026-12-22')!)).toEqual(old);
  });
  it('come back the same', () => {
    const full = encodeTask(task('full', { tags: ['work', 'Q1 plan'], order: 570.25, autoStart: true, subtasks: [{ id: '00000000-0000-4000-8000-00000000ABCD', title: 's', minutes: 5 }] }));
    expect(encodeTask(decodeTask(JSON.parse(JSON.stringify(full)), '2026-12-22')!)).toEqual(full);
    const item = encodeItem({ id: '00000000-0000-4000-8000-00000000ABCE', title: 'i', emoji: '📝', priority: 'none', done: false, createdAt: '2026-12-01T00:00:00.000Z', tags: ['home'] });
    expect(encodeItem(decodeItem(item)!)).toEqual(item);
  });
  it('tags are tidied', () => {
    expect(cleanTags([' #Work ', 'work', '', 'deep  focus', '##home'])).toEqual(['Work', 'deep focus', 'home']);
  });
});

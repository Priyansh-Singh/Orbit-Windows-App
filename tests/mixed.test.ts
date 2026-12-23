// Orbit before tags, timed steps and the rest, syncing with Orbit after them. The old one is a checkout of an earlier commit.
import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { emptyData, type AppData, type PlanTask } from '../src/model/types';
import { MemoryStorage } from '../src/sync/github';
import { runCycle } from '../src/sync/runner';
const OLD = process.env.OLD_ORBIT ?? '';

describe.skipIf(!existsSync(OLD))('an older Orbit in the mix', () => {
  it('keeps new details alive, and both end up the same', async () => {
    const old = (await import(/* @vite-ignore */ `${OLD}/src/sync/runner.ts`)) as { runCycle: typeof runCycle };
    const repo = new MemoryStorage();
    const T = (id: string, title: string, x: Partial<PlanTask> = {}): PlanTask => ({ id: `00000000-0000-4000-8000-00000000000${id}`, title, emoji: 'x', color: 3, minutes: 25, timeOfDay: 'anytime', repeatDays: [], date: '2026-12-22', startDate: '2026-12-22', excludedDates: [], notes: '', subtasks: [], createdAt: '2026-12-22T09:00:00.000Z', ...x });
    const S = { id: '00000000-0000-4000-8000-0000000000AA', title: 'step', minutes: 4 };
    const now = (n: number) => Date.UTC(2026, 11, 22, 10, 0, n);
    const A = { id: 'aaaa', name: 'new', app: 'new' }, B = { id: 'bbbb', name: 'old', app: 'old' };
    const start: AppData = { ...emptyData(), onboarded: true, tasks: [T('1', 'New', { tags: ['work'], order: 570.25, autoStart: true, color: 0x1000000 + 0x3366ff, subtasks: [S] }), T('2', 'Plain')] };

    let a = await runCycle(repo, start, 'keepThisDevice', A, undefined, now(0));
    let b = await old.runCycle(repo, emptyData(), 'useFolderCopy', B, undefined, now(1));
    // The old one changes something else, ticks the new task off, and syncs a few times.
    b.merged.tasks.find((t) => t.title === 'Plain')!.title = 'Plainer';
    b.merged.status['2026-12-22'] = { [T('1', '').id]: 'done' };
    b = await old.runCycle(repo, b.merged, undefined, B, b.state, now(10));
    b = await old.runCycle(repo, b.merged, undefined, B, b.state, now(11));
    a = await runCycle(repo, a.merged, undefined, A, a.state, now(12));
    const mine = () => a.merged.tasks.find((t) => t.id === T('1', '').id)!;
    expect(mine()).toMatchObject({ title: 'New', tags: ['work'], order: 570.25, autoStart: true, color: 0x1000000 + 0x3366ff, subtasks: [S] });
    expect(a.merged.tasks.map((t) => t.title).sort()).toEqual(['New', 'Plainer']);
    expect(a.merged.status['2026-12-22']).toEqual({ [T('1', '').id]: 'done' });
    // Nobody keeps writing.
    const writes = repo.writes;
    b = await old.runCycle(repo, b.merged, undefined, B, b.state, now(20));
    a = await runCycle(repo, a.merged, undefined, A, a.state, now(21));
    expect(repo.writes).toBe(writes);
    // When the old one edits that very task, its edit wins and nothing breaks.
    b.merged.tasks.find((t) => t.title === 'New')!.title = 'Newer';
    b = await old.runCycle(repo, b.merged, undefined, B, b.state, now(30));
    a = await runCycle(repo, a.merged, undefined, A, a.state, now(31));
    expect(mine().title).toBe('Newer');
    const again = repo.writes;
    b = await old.runCycle(repo, b.merged, undefined, B, b.state, now(40));
    a = await runCycle(repo, a.merged, undefined, A, a.state, now(41));
    expect(repo.writes).toBe(again);
  });
});

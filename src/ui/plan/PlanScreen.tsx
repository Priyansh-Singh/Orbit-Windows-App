// The plan: a toolbar and a day, week or month view inside the boxed main panel.
import { useEffect, useRef } from 'preact/hooks';
import { addDays, dayKey, isToday, monthName, startOfWeek, weekdayLong } from '../../model/day';
import { store } from '../../model/store';
import { PlannerOrb } from '../art';
import { IconLeft, IconPlus, IconRight } from '../icons';
import { ui, useSubscribe, type PlanMode } from '../state';
import { DayView } from './DayView';
import { MonthView } from './MonthView';
import { WeekView } from './WeekView';

function title(mode: PlanMode, cursor: Date): { main: string; sub?: string } {
  if (mode === 'day') {
    const date = `${monthName(cursor).slice(0, 3)} ${cursor.getDate()}`;
    if (isToday(cursor)) return { main: 'Today', sub: `${weekdayLong(cursor)}, ${date}` };
    if (isToday(addDays(cursor, -1))) return { main: 'Tomorrow', sub: `${weekdayLong(cursor)}, ${date}` };
    if (isToday(addDays(cursor, 1))) return { main: 'Yesterday', sub: `${weekdayLong(cursor)}, ${date}` };
    return { main: weekdayLong(cursor), sub: date };
  }
  if (mode === 'week') {
    const start = startOfWeek(cursor);
    const end = addDays(start, 6);
    const a = `${monthName(start).slice(0, 3)} ${start.getDate()}`;
    const b = start.getMonth() === end.getMonth() ? `${end.getDate()}` : `${monthName(end).slice(0, 3)} ${end.getDate()}`;
    return { main: `${a} – ${b}` };
  }
  return { main: `${monthName(cursor)} ${cursor.getFullYear()}` };
}

function step(mode: PlanMode, cursor: Date, dir: number): Date {
  if (mode === 'day') return addDays(cursor, dir);
  if (mode === 'week') return addDays(cursor, dir * 7);
  return new Date(cursor.getFullYear(), cursor.getMonth() + dir, 1, 12);
}

function Toolbar() {
  useSubscribe(ui);
  const search = useRef<HTMLInputElement>(null);
  const t = title(ui.planMode, ui.cursor);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (ui.editor || ui.brainDump || ui.menu) return;
      const typing = e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement;
      if (e.ctrlKey && e.key.toLowerCase() === 'f') {
        e.preventDefault();
        search.current?.focus();
      } else if (!typing && !e.ctrlKey && !e.altKey && e.key === 'ArrowLeft') {
        ui.set({ cursor: step(ui.planMode, ui.cursor, -1) });
      } else if (!typing && !e.ctrlKey && !e.altKey && e.key === 'ArrowRight') {
        ui.set({ cursor: step(ui.planMode, ui.cursor, 1) });
      } else if (!typing && !e.ctrlKey && e.key.toLowerCase() === 't') {
        ui.set({ cursor: new Date() });
      } else if (!typing && !e.ctrlKey && ['d', 'w', 'm'].includes(e.key.toLowerCase())) {
        ui.set({ planMode: ({ d: 'day', w: 'week', m: 'month' } as const)[e.key.toLowerCase() as 'd' | 'w' | 'm'] });
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return (
    <div class="toolbar">
      <div class="group">
        <h1>{t.main}</h1>
        {t.sub && <span class="muted" style={{ fontSize: 12, marginLeft: -2 }}>{t.sub}</span>}
        <button class="btn" onClick={() => ui.set({ cursor: new Date() })}>Today</button>
        <div style={{ display: 'flex', gap: 4 }}>
          <button class="btn icon" aria-label="Previous" onClick={() => ui.set({ cursor: step(ui.planMode, ui.cursor, -1) })}><IconLeft size={14} /></button>
          <button class="btn icon" aria-label="Next" onClick={() => ui.set({ cursor: step(ui.planMode, ui.cursor, 1) })}><IconRight size={14} /></button>
        </div>
        <div class="seg" role="tablist" aria-label="View">
          {(['day', 'week', 'month'] as PlanMode[]).map((m) => (
            <button key={m} role="tab" aria-selected={ui.planMode === m} class={ui.planMode === m ? 'on' : ''} onClick={() => ui.set({ planMode: m })}>
              {m[0].toUpperCase() + m.slice(1)}
            </button>
          ))}
        </div>
      </div>
      <div class="group">
        <input ref={search} class="field" style={{ width: 200 }} type="search" placeholder="Search tasks" aria-label="Search tasks" value={ui.search}
          onInput={(e) => ui.set({ search: (e.target as HTMLInputElement).value })}
          onKeyDown={(e) => e.key === 'Escape' && (ui.set({ search: '' }), (e.target as HTMLInputElement).blur())} />
        <button class="btn" onClick={() => ui.set({ brainDump: true })}><PlannerOrb size={16} />Brain dump</button>
        <button class="btn primary" onClick={() => ui.set({ editor: { day: dayKey(ui.cursor) } })}><IconPlus size={13} />New task</button>
      </div>
    </div>
  );
}

export function PlanScreen() {
  useSubscribe(ui, store);
  return (
    <>
      <Toolbar />
      {ui.planMode === 'day' && <DayView date={ui.cursor} />}
      {ui.planMode === 'week' && <WeekView date={ui.cursor} />}
      {ui.planMode === 'month' && <MonthView date={ui.cursor} />}
    </>
  );
}

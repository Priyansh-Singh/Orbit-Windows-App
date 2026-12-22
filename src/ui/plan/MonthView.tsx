// The month: a calendar grid; a day opens in the day view.
import { addDays, dayKey, firstWeekday, isToday, startOfWeek, weekdayShort } from '../../model/day';
import { groupDay, routineState, ROUTINE_TITLE } from '../../model/routines';
import { store } from '../../model/store';
import { pastel } from '../art';
import { TodIcon } from '../icons';
import { ui, useSubscribe } from '../state';
import { matches } from './common';
import { grab } from './drag';

export function MonthView({ date }: { date: Date }) {
  useSubscribe(store);
  const first = new Date(date.getFullYear(), date.getMonth(), 1, 12);
  const gridStart = startOfWeek(first, firstWeekday());
  const weeks = Math.ceil((Math.round((first.getTime() - gridStart.getTime()) / 86_400_000) + new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate()) / 7);
  const cells = Array.from({ length: weeks * 7 }, (_, i) => addDays(gridStart, i));
  return (
    <div class="scroll" style={{ display: 'flex', flexDirection: 'column' }}>
      <div class="mo" style={{ gridTemplateRows: `auto repeat(${weeks}, minmax(96px, 1fr))` }}>
        {cells.slice(0, 7).map((d) => <div key={`h${d.getDay()}`} class="dn">{weekdayShort(d)}</div>)}
        {cells.map((d) => {
          const key = dayKey(d);
          // One-off tasks first: they say more about a day than the daily routine does.
          const tasks = store.tasksOn(d).filter((t) => matches(t, ui.search)).sort((a, b) => Number(a.repeatDays.length > 0) - Number(b.repeatDays.length > 0));
          const p = store.dayProgress(d);
          const out = d.getMonth() !== date.getMonth();
          const { routines, rest } = store.settings.groupRoutines && !ui.search.trim() ? groupDay(tasks) : { routines: [], rest: tasks };
          const shown = rest.slice(0, 3);
          const hidden = rest.length - shown.length;
          const settled = routines.every((r) => routineState(r.tasks, (t) => store.statusOf(t, key)).finished);
          return (
            <button key={key} class={`mocell ${out ? 'out' : ''} ${isToday(d) ? 'today' : ''}`} data-dropday={key} onClick={() => ui.set({ planMode: 'day', cursor: d })}
              aria-label={`${d.toDateString()}, ${tasks.length} tasks`}>
              <span class="n">
                <b style={{ fontWeight: 400 }}>{d.getDate()}</b>
                {p.total > 0 && p.done + p.skipped === p.total && <span style={{ fontFamily: 'var(--sans)', fontSize: 10.5, color: 'var(--ok)' }}>All done</span>}
              </span>
              {shown.map((t) => (
                <span key={t.id} class={`mt ${store.statusOf(t, key) === 'done' ? 'done' : ''}`} onPointerDown={(e) => (e.stopPropagation(), grab(e, t, key))}>
                  <span style={{ width: 6, height: 6, borderRadius: '50%', background: pastel(t.color), flex: 'none' }} />
                  {t.emoji} {t.title}
                </span>
              ))}
              {hidden > 0 && <span class="more">+{hidden} more</span>}
              {/* The routine is the same most days, so it's one quiet line. */}
              {routines.length > 0 && (
                <span class={`mt mr ${settled ? 'done' : ''}`}>{routines.map((r) => <TodIcon key={r.tod} tod={r.tod} size={11} />)}{routines.length === 1 ? ROUTINE_TITLE[routines[0].tod] : 'Routines'}</span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}

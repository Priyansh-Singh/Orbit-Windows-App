// The month: a calendar grid; a day opens in the day view.
import { addDays, dayKey, firstWeekday, isToday, startOfWeek, weekdayShort } from '../../model/day';
import { groupDay, routineState, ROUTINE_TITLE } from '../../model/routines';
import { store } from '../../model/store';
import { pastel } from '../art';
import { TodIcon } from '../icons';
import { ui, useSubscribe } from '../state';
import { calendars } from '../../calendars';
import { matches } from './common';
import { grab } from './drag';
import { eventsFor } from './Events';

export function MonthView({ date }: { date: Date }) {
  useSubscribe(store, calendars);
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
          // What's still to do first, and one-off tasks before the daily routine: they say more about a day.
          const tasks = store.tasksOn(d).filter((t) => matches(t, ui.search)).sort((a, b) => Number(!!store.statusOf(a, key)) - Number(!!store.statusOf(b, key)) || Number(a.repeatDays.length > 0) - Number(b.repeatDays.length > 0));
          const p = store.dayProgress(d);
          const out = d.getMonth() !== date.getMonth();
          const { routines, rest } = store.settings.groupRoutines && !ui.search.trim() ? groupDay(tasks) : { routines: [], rest: tasks };
          const events = eventsFor(d, ui.search);
          const shownEvents = events.slice(0, rest.length ? 2 : 3);
          const shown = rest.slice(0, 3 - shownEvents.length);
          const hidden = rest.length - shown.length + events.length - shownEvents.length;
          const settled = routines.every((r) => routineState(r.tasks, (t) => store.statusOf(t, key)).finished);
          return (
            <button key={key} class={`mocell ${out ? 'out' : ''} ${isToday(d) ? 'today' : ''}`} data-dropday={key} onClick={() => ui.set({ planMode: 'day', cursor: d })}
              aria-label={`${d.toDateString()}, ${tasks.length} tasks${events.length ? `, ${events.length} calendar event${events.length === 1 ? '' : 's'}` : ''}`}>
              <span class="n">
                <b style={{ fontWeight: 400 }}>{d.getDate()}</b>
                {p.total > 0 && p.done + p.skipped === p.total && <span style={{ fontFamily: 'var(--sans)', fontSize: 10.5, color: 'var(--ok)' }}>All done</span>}
              </span>
              {shownEvents.map((e) => <span key={e.event.id} class="mt ev" style={{ '--ev': pastel(calendars.source(e.event.calendarId)?.color ?? 9) }}>{e.event.title}</span>)}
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

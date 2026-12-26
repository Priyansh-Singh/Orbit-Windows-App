// The week: a time grid with an "anytime" row, as in the week view mockup.
import { useEffect, useRef, useState } from 'preact/hooks';
import { addDays, dateFromKey, dayKey, duration, hourLabel, isToday, minuteOfDay, startOfWeek, timeString, weekdayShort } from '../../model/day';
import { groupDay, isOpen, routineLine, routineState, ROUTINE_TITLE, toggleOpen } from '../../model/routines';
import { calendars } from '../../calendars';
import type { DayEvent } from '../../model/calendar';
import { draftForDay } from '../../model/draft';
import { store } from '../../model/store';
import { TIME_LABEL, timeOfDayFromMinute, type PlanTask, type TimeOfDay } from '../../model/types';
import { EmojiBadge } from '../art';
import { IconCheck, IconDown, TodIcon } from '../icons';
import { ui, useSubscribe } from '../state';
import { EventBlock, eventsFor } from './Events';
import { matches, openDetail, openMenu } from './common';
import { grab, WEEK_HOUR as HOUR } from './drag';

interface Timed {
  startMinute?: number;
  minutes: number;
}

interface Placed<T extends Timed = PlanTask> {
  task: T;
  col: number;
  cols: number;
}

/** Where a block sits in its day's column. */
function boxOf(p: Placed<Timed>, top: number) {
  const gap = 2;
  // One that runs past midnight stops at the bottom of its day.
  const height = Math.max(26, (Math.min(p.task.minutes, 1440 - p.task.startMinute!) / 60) * HOUR - 2);
  return { top: (p.task.startMinute! / 60) * HOUR - top + 1, height, left: `calc(${(p.col / p.cols) * 100}% + ${gap}px)`, width: `calc(${100 / p.cols}% - ${gap * 2}px)` };
}

/** Side-by-side columns for tasks that overlap, like a calendar. */
export function layoutDay<T extends Timed>(tasks: T[]): Placed<T>[] {
  const timed = tasks.filter((t) => t.startMinute !== undefined).sort((a, b) => a.startMinute! - b.startMinute! || b.minutes - a.minutes);
  const out: Placed<T>[] = [];
  let cluster: Placed<T>[] = [];
  let clusterEnd = -1;
  let colEnds: number[] = [];
  const close = () => {
    const cols = colEnds.length;
    for (const p of cluster) p.cols = cols;
    out.push(...cluster);
    cluster = [];
    colEnds = [];
  };
  for (const task of timed) {
    const start = task.startMinute!;
    const end = start + Math.max(task.minutes, 20);
    if (cluster.length && start >= clusterEnd) close();
    let col = colEnds.findIndex((e) => e <= start);
    if (col < 0) {
      col = colEnds.length;
      colEnds.push(end);
    } else colEnds[col] = end;
    cluster.push({ task, col, cols: 1 });
    clusterEnd = Math.max(clusterEnd, end);
  }
  close();
  return out;
}

function Block({ p, dateKey, top }: { p: Placed; dateKey: string; top: number }) {
  const t = p.task;
  const status = store.statusOf(t, dateKey);
  const box = boxOf(p, top);
  const upNext = store.upNextId(dateFromKey(dateKey)) === t.id;
  return (
    <button class={`blk ${status ?? ''} ${upNext && !status ? 'now' : ''}`} aria-label={`${t.title}, ${timeString(t.startMinute!)}${status ? `, ${status}` : ''}`}
      style={box}
      onPointerDown={(e) => grab(e, t, dateKey)} onClick={() => openDetail(t, dateKey)} onDblClick={(e) => e.stopPropagation()} onContextMenu={(e) => openMenu(t, dateKey, e)}>
      <span class="t"><EmojiBadge emoji={t.emoji} color={t.color} size={19} muted={!!status} /><span class="n">{t.title}</span></span>
      {box.height >= 40 && <small>{timeString(t.startMinute!)} · {duration(t.minutes)}</small>}
    </button>
  );
}

/** One day's morning, afternoon or night routine. It opens that day with the routine unfolded. */
function RoutineChip({ tod, tasks, day }: { tod: TimeOfDay; tasks: PlanTask[]; day: Date }) {
  const key = dayKey(day);
  const s = routineState(tasks, (t) => store.statusOf(t, key));
  const open = () => {
    store.updateSettings({ openRoutines: toggleOpen(store.settings.openRoutines, tod, true) });
    ui.set({ planMode: 'day', cursor: day });
  };
  return (
    <button class={`rchip ${s.finished ? 'finished' : ''}`} title={`${ROUTINE_TITLE[tod]}: ${routineLine(s)}`} aria-label={`${ROUTINE_TITLE[tod]}, ${weekdayShort(day)} ${day.getDate()}, ${routineLine(s)}`} onClick={open} onDblClick={(e) => e.stopPropagation()}>
      <span class={`rdot tod-${tod}`}>{s.finished ? <IconCheck size={10} /> : <TodIcon tod={tod} size={10} />}</span>
      <span class="n">{tod === 'evening' ? 'Night' : TIME_LABEL[tod]}</span>
      <small>{s.done + s.skipped}/{s.total}</small>
    </button>
  );
}

export function WeekView({ date }: { date: Date }) {
  useSubscribe(store, calendars);
  const [now, setNow] = useState(new Date());
  const scroller = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(t);
  }, []);
  const start = startOfWeek(date);
  const days = Array.from({ length: 7 }, (_, i) => addDays(start, i));
  const list = store.settings.openRoutines;
  // The daily routine would fill all seven days with the same blocks, so it gets one line of its own on top.
  const grouping = store.settings.groupRoutines && !ui.search.trim();
  const unfolded = isOpen(list, 'week');
  const found = days.map((d) => store.tasksOn(d).filter((t) => matches(t, ui.search)));
  const grouped = found.map((tasks) => (grouping ? groupDay(tasks) : { routines: [], rest: tasks }));
  const perDay = unfolded ? found : grouped.map((g) => g.rest);

  const events = days.map((d) => eventsFor(d, ui.search));
  const timedEvents = events.map((list) => list.filter((e) => !e.allDay));

  let firstHour = 6;
  let lastHour = 23;
  for (const list of [...perDay, ...timedEvents]) {
    for (const t of list) {
      if (t.startMinute === undefined) continue;
      firstHour = Math.min(firstHour, Math.floor(t.startMinute / 60));
      lastHour = Math.max(lastHour, Math.min(24, Math.ceil((t.startMinute + t.minutes) / 60)));
    }
  }
  const top = firstHour * HOUR;
  const gridHeight = (lastHour - firstHour) * HOUR;
  const nowMinute = minuteOfDay(now);
  const hours = Array.from({ length: lastHour - firstHour }, (_, i) => firstHour + i);

  useEffect(() => {
    // Open the week near the current time, on a whole hour so no block is cut in half at the top.
    const el = scroller.current;
    if (el) el.scrollTop = Math.max(0, (Math.floor(nowMinute / 60) - 2 - firstHour) * HOUR);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dayKey(start)]);

  const newAt = (day: Date, e: MouseEvent) => {
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const minute = Math.max(0, Math.min(1410, Math.floor((((e.clientY - rect.top + top) / HOUR) * 60) / 30) * 30));
    ui.set({ quick: draftForDay(dayKey(day), timeOfDayFromMinute(minute), minute) });
  };

  return (
    <div class="scroll" ref={scroller}>
      <div class="wk">
        <div class="wkgrid wkhead">
          <div />
          {days.map((d) => (
            <div key={dayKey(d)} class={isToday(d) ? 'today' : ''} data-dropday={dayKey(d)}>
              <button onClick={() => ui.set({ planMode: 'day', cursor: d })} aria-label={`Open ${weekdayShort(d)} ${d.getDate()}`}>
                <span class="dn">{weekdayShort(d)}</span>
                <span class="num">{d.getDate()}</span>
                <span class="bar1" />
              </button>
            </div>
          ))}
        </div>
        {grouped.some((g) => g.routines.length > 0) && (
          <div class="wkgrid wkany wkrou">
            <button class={`lbl ${unfolded ? '' : 'closed'}`} aria-expanded={unfolded} aria-label="Show routine tasks in the week" title={unfolded ? 'Fold the routines away' : 'Show every routine task in the week'}
              onClick={() => store.updateSettings({ openRoutines: toggleOpen(list, 'week', !unfolded) })}>Routines<span class="chev"><IconDown size={9} /></span></button>
            {days.map((d, i) => (
              <div key={dayKey(d)}>{grouped[i].routines.map((r) => <RoutineChip key={r.tod} tod={r.tod} tasks={r.tasks} day={d} />)}</div>
            ))}
          </div>
        )}
        <div class="wkgrid wkany">
          <div class="lbl">Anytime</div>
          {days.map((d, i) => {
            const key = dayKey(d);
            const settled = (t: PlanTask) => Number(!!store.statusOf(t, key));
            const any = perDay[i].filter((t) => t.startMinute === undefined).sort((a, b) => settled(a) - settled(b));
            return (
              <div key={key} data-any={key} onDblClick={() => ui.set({ quick: draftForDay(key) })}>
                {events[i].filter((e) => e.allDay).map((e) => <EventBlock key={e.event.id} event={e} dateKey={key} />)}
                {any.map((t) => {
                  const status = store.statusOf(t, key);
                  return (
                    <button key={t.id} class={`anychip ${status ?? ''}`} onPointerDown={(e) => grab(e, t, key)} onClick={() => openDetail(t, key)} onDblClick={(e) => e.stopPropagation()} onContextMenu={(e) => openMenu(t, key, e)}>
                      <EmojiBadge emoji={t.emoji} color={t.color} size={19} muted={!!status} />
                      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{t.title}</span>
                    </button>
                  );
                })}
              </div>
            );
          })}
        </div>
        <div class="wkgrid" style={{ height: gridHeight + 8 }}>
          <div class="hours">
            {hours.map((h) => (
              <span key={h} style={{ top: (h - firstHour) * HOUR }}>{h === firstHour ? '' : hourLabel(h)}</span>
            ))}
          </div>
          {days.map((d, i) => {
            const key = dayKey(d);
            const today = isToday(d);
            return (
              <div key={key} class={`wkcol ${today ? 'today' : ''}`} data-col={key} data-top={top} style={{ backgroundSize: `100% ${HOUR}px` }}
                onDblClick={(e) => newAt(d, e)}>
                {layoutDay<PlanTask | DayEvent>([...timedEvents[i], ...perDay[i]]).map((p) =>
                  'event' in p.task ? <EventBlock key={p.task.event.id} event={p.task} dateKey={key} box={boxOf(p, top)} /> : <Block key={p.task.id} p={p as Placed} dateKey={key} top={top} />,
                )}
                {today && nowMinute >= firstHour * 60 && nowMinute <= lastHour * 60 && (
                  <div class="wknow" style={{ top: ((nowMinute / 60) * HOUR) - top }} />
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}


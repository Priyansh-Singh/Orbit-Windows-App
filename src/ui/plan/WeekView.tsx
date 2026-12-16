// The week: a time grid with an "anytime" row, as in the week view mockup.
import { useEffect, useRef, useState } from 'preact/hooks';
import { addDays, dayKey, hourLabel, isToday, minuteOfDay, startOfWeek, timeString, weekdayShort } from '../../model/day';
import { store } from '../../model/store';
import { timeOfDayFromMinute, type PlanTask } from '../../model/types';
import { pastel } from '../art';
import { ui, useSubscribe } from '../state';
import { matches, openMenu, taskColors } from './common';

const HOUR = 44;

interface Placed {
  task: PlanTask;
  col: number;
  cols: number;
}

/** Side-by-side columns for tasks that overlap, like a calendar. */
export function layoutDay(tasks: PlanTask[]): Placed[] {
  const timed = tasks.filter((t) => t.startMinute !== undefined).sort((a, b) => a.startMinute! - b.startMinute! || b.minutes - a.minutes);
  const out: Placed[] = [];
  let cluster: Placed[] = [];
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

/** Task colours over the panel colour, so the time line doesn't show through. */
function opaque(color: number) {
  const c = taskColors(color);
  return { borderColor: c.borderColor, background: `linear-gradient(${c.background}, ${c.background}), var(--panel)` };
}

function Block({ p, dateKey, top }: { p: Placed; dateKey: string; top: number }) {
  const t = p.task;
  const status = store.statusOf(t, dateKey);
  const height = Math.max(22, (t.minutes / 60) * HOUR - 2);
  const gap = 2;
  return (
    <button class={`blk ${status ?? ''}`} aria-label={`${t.title}, ${timeString(t.startMinute!)}${status ? `, ${status}` : ''}`}
      style={{ ...opaque(t.color), top: ((t.startMinute! / 60) * HOUR) - top + 1, height, left: `calc(${(p.col / p.cols) * 100}% + ${gap}px)`, width: `calc(${100 / p.cols}% - ${gap * 2}px)` }}
      onClick={(e) => openMenu(t, dateKey, e)} onContextMenu={(e) => openMenu(t, dateKey, e)}>
      <span class="t"><span class="dot" style={{ background: pastel(t.color) }} /><span>{t.emoji} {t.title}</span></span>
      {height >= 38 && <small>{timeString(t.startMinute!)} – {timeString((t.startMinute! + t.minutes) % 1440)}</small>}
    </button>
  );
}

export function WeekView({ date }: { date: Date }) {
  useSubscribe(store);
  const [now, setNow] = useState(new Date());
  const scroller = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(t);
  }, []);
  const start = startOfWeek(date);
  const days = Array.from({ length: 7 }, (_, i) => addDays(start, i));
  const perDay = days.map((d) => store.tasksOn(d).filter((t) => matches(t, ui.search)));

  let firstHour = 6;
  let lastHour = 23;
  for (const list of perDay) {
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
    // Open the week near the current time.
    const el = scroller.current;
    if (el) el.scrollTop = Math.max(0, ((nowMinute / 60) * HOUR) - top - 140);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dayKey(start)]);

  const newAt = (day: Date, e: MouseEvent) => {
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const minute = Math.max(0, Math.min(1410, Math.floor((((e.clientY - rect.top + top) / HOUR) * 60) / 30) * 30));
    ui.set({ editor: { day: dayKey(day), timeOfDay: timeOfDayFromMinute(minute), startMinute: minute } });
  };

  return (
    <div class="scroll" ref={scroller}>
      <div class="wk">
        <div class="wkgrid wkhead">
          <div style={{ borderLeft: 'none' }} />
          {days.map((d) => (
            <div key={dayKey(d)} class={isToday(d) ? 'today' : ''}>
              <button onClick={() => ui.set({ planMode: 'day', cursor: d })} aria-label={`Open ${weekdayShort(d)} ${d.getDate()}`}>
                <span class="dn">{weekdayShort(d)}</span>
                <span class="num">{d.getDate()}</span>
              </button>
            </div>
          ))}
        </div>
        <div class="wkgrid wkany">
          <div class="lbl">Anytime</div>
          {days.map((d, i) => {
            const key = dayKey(d);
            const any = perDay[i].filter((t) => t.startMinute === undefined);
            return (
              <div key={key} onDblClick={() => ui.set({ editor: { day: key, timeOfDay: 'anytime' } })}>
                {any.map((t) => {
                  const status = store.statusOf(t, key);
                  return (
                    <button key={t.id} class={`anychip ${status ?? ''}`} onClick={(e) => openMenu(t, key, e)} onContextMenu={(e) => openMenu(t, key, e)}>
                      <span class="dot" style={{ background: pastel(t.color) }} />
                      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{t.emoji} {t.title}</span>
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
              <div key={key} class={`wkcol ${today ? 'today' : ''}`} style={{ backgroundSize: `100% ${HOUR}px` }}
                onDblClick={(e) => newAt(d, e)}>
                {layoutDay(perDay[i]).map((p) => <Block key={p.task.id} p={p} dateKey={key} top={top} />)}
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


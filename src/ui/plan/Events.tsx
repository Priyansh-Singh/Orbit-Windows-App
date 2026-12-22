// Calendar events in the plan. They come from other apps, so Orbit shows them and never changes them:
// one can be hidden here, or turned into a task of your own (EventViews.swift on the iPhone).
import type { ComponentChildren } from 'preact';
import { calendars } from '../../calendars';
import { sortKey } from '../../model/arrange';
import { taskFromEvent, type DayEvent } from '../../model/calendar';
import { guessEmoji } from '../../model/catalog';
import { dateFromKey, dayKey, isToday, minuteOfDay, timeString } from '../../model/day';
import { store } from '../../model/store';
import type { PlanTask } from '../../model/types';
import { pastel } from '../art';
import { IconCalendar, IconEye, IconPlus } from '../icons';
import { Menu } from '../menu';
import { ui } from '../state';

export interface EventRequest {
  event: DayEvent;
  key: string;
  x: number;
  y: number;
}

/** The events of a day, or the ones the search finds. */
export function eventsFor(date: Date, search: string): DayEvent[] {
  const words = search.trim().toLowerCase();
  const all = calendars.on(date);
  return words ? all.filter((e) => `${e.event.title} ${e.event.place ?? ''}`.toLowerCase().includes(words)) : all;
}

const color = (e: DayEvent) => pastel(calendars.source(e.event.calendarId)?.color ?? 9);

export function eventTime(e: DayEvent): string {
  if (e.allDay) return 'All day';
  return e.minutes ? `${timeString(e.startMinute)} – ${timeString((e.startMinute + e.minutes) % 1440)}` : timeString(e.startMinute);
}

const openEventMenu = (event: DayEvent, key: string) => (e: MouseEvent) => {
  e.preventDefault();
  e.stopPropagation();
  // From the keyboard there's no mouse to open it at.
  const box = (e.currentTarget as HTMLElement).getBoundingClientRect();
  ui.set({ event: { event, key, x: e.clientX || box.left + 40, y: e.clientY || box.bottom } });
};

const look = (e: DayEvent, key: string) => ({
  style: { '--ev': color(e) },
  title: [e.event.title, eventTime(e), e.event.place].filter(Boolean).join('\n'),
  'aria-label': `${e.event.title}, ${eventTime(e)}, calendar event`,
  onClick: openEventMenu(e, key),
  onContextMenu: openEventMenu(e, key),
});

const over = (e: DayEvent, key: string) => !e.allDay && key === dayKey(new Date()) && e.startMinute + e.minutes <= minuteOfDay(new Date());

export function EventCard({ event: e, dateKey }: { event: DayEvent; dateKey: string }) {
  return (
    <button class={`event ${over(e, dateKey) ? 'over' : ''}`} {...look(e, dateKey)}>
      <span class="tt"><b>{e.event.title}</b><small>{[eventTime(e), e.event.place].filter(Boolean).join(' · ')}</small></span>
      <IconCalendar size={14} />
    </button>
  );
}

/** In the week's grid (top, height and place are worked out there) or its Anytime row. */
export function EventBlock({ event: e, dateKey, box }: { event: DayEvent; dateKey: string; box?: Record<string, string | number> }) {
  const l = look(e, dateKey);
  return (
    <button {...l} class={`event ${box ? 'evblk' : 'evchip'} ${over(e, dateKey) ? 'over' : ''}`} style={{ ...l.style, ...box }} onDblClick={(x: MouseEvent) => x.stopPropagation()}>
      <span class="tt"><b>{e.event.title}</b>{box && Number(box.height) >= 40 && <small>{eventTime(e)}</small>}</span>
    </button>
  );
}

/** Tasks and events of one part of the day in one list, in order of time. */
export function mix(tasks: PlanTask[], events: DayEvent[], task: (t: PlanTask) => ComponentChildren, event: (e: DayEvent) => ComponentChildren): ComponentChildren[] {
  const out: ComponentChildren[] = [];
  const waiting = [...events];
  for (const t of tasks) {
    while (waiting.length && (waiting[0].allDay || waiting[0].startMinute <= sortKey(t))) out.push(event(waiting.shift()!));
    out.push(task(t));
  }
  return [...out, ...waiting.map(event)];
}

export function EventMenu({ request }: { request: EventRequest }) {
  const { event: e, key } = request;
  const close = () => ui.set({ event: null });
  const calendar = calendars.source(e.event.calendarId);
  const makeTask = () => {
    close();
    const task = taskFromEvent(e, dateFromKey(key), guessEmoji(e.event.title, '📅'), calendar?.color ?? 9);
    store.addTask(task);
    calendars.hide(e.event);
    ui.set({ detail: { id: task.id, key } });
    ui.say(isToday(dateFromKey(key)) ? 'Added to today' : 'Added as a task');
  };
  return (
    <Menu at={{ x: request.x, y: request.y }} onClose={close} head={`${e.event.title} · ${eventTime(e)}`}>
      {(calendar || e.event.place) && <div class="menunote">{[calendar?.name, e.event.place].filter(Boolean).join(' · ')}</div>}
      <button role="menuitem" onClick={makeTask}><IconPlus size={14} />Make it a task</button>
      <button role="menuitem" onClick={() => (close(), calendars.hide(e.event), ui.say('Hidden from your plan'))}><IconEye size={14} />Hide it from Orbit</button>
    </Menu>
  );
}

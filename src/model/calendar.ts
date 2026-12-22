// Reads calendars other apps publish (Google, Outlook, iCloud…) as iCalendar files, and says what's on each day.
// Orbit only shows them: it never changes a calendar. On the iPhone, CalendarEvents.swift does this with the phone's own calendars.
import ICAL from 'ical.js';
import { dayKey, minuteOfDay } from './day';
import { isoNow, newId, timeOfDayFromMinute, type PlanTask, type TimeOfDay } from './types';

export interface CalendarEvent {
  /** The same each time the calendar is read: the event and when this one starts. */
  id: string;
  calendarId: string;
  title: string;
  place?: string;
  allDay: boolean;
  start: Date;
  end: Date;
}

/** One event as it falls on one day. */
export interface DayEvent {
  event: CalendarEvent;
  allDay: boolean;
  startMinute: number;
  minutes: number;
  timeOfDay: TimeOfDay;
}

const MAX_REPEATS = 20_000;

/** Google and Outlook hand out webcal:// and https:// addresses for the same thing. */
export function calendarUrl(text: string): string | undefined {
  try {
    const url = new URL(text.trim().replace(/^webcals?:\/\//i, 'https://'));
    return url.protocol === 'https:' && url.hostname.includes('.') ? url.href : undefined;
  } catch {
    return undefined;
  }
}

export class ParsedCalendar {
  readonly name: string;
  private readonly events: ICAL.Event[] = [];

  /** Throws if it isn't a calendar. */
  constructor(readonly id: string, text: string) {
    const root = new ICAL.Component(ICAL.parse(text));
    if (root.name !== 'vcalendar') throw new Error('not a calendar');
    this.name = String(root.getFirstPropertyValue('x-wr-calname') ?? '');
    for (const tz of root.getAllSubcomponents('vtimezone')) ICAL.TimezoneService.register(tz);
    const all = root.getAllSubcomponents('vevent').map((c) => new ICAL.Event(c));
    const main = new Map<string, ICAL.Event>();
    for (const e of all) if (!e.isRecurrenceException()) main.set(e.uid, e);
    for (const e of all) {
      // One changed time of a repeating event stands by itself: it may have moved to another month.
      if (e.isRecurrenceException()) main.get(e.uid)?.relateException(e);
      this.events.push(e);
    }
  }

  between(from: Date, to: Date): CalendarEvent[] {
    const out: CalendarEvent[] = [];
    const add = (e: ICAL.Event, start: ICAL.Time, end?: ICAL.Time) => {
      const allDay = start.isDate;
      const a = local(start);
      const b = end ? local(end) : a;
      if (b < from || a >= to || (b.getTime() === from.getTime() && b > a)) return;
      out.push({
        id: `${this.id}|${e.uid}|${start.toString()}`, calendarId: this.id, title: e.summary?.trim() || 'Busy', allDay, start: a, end: b < a ? a : b,
        ...(e.location?.trim() ? { place: e.location.trim() } : {}),
      });
    };
    for (const event of this.events) {
      try {
        if (cancelled(event)) continue;
        if (event.isRecurrenceException() || !event.isRecurring()) {
          add(event, event.startDate, event.endDate);
          continue;
        }
        const it = event.iterator();
        for (let n = 0; n < MAX_REPEATS; n++) {
          const next = it.next();
          if (!next || local(next) >= to) break;
          const d = event.getOccurrenceDetails(next);
          if (d.item !== event && d.item.recurrenceId.compare(next) === 0) continue;
          add(d.item, d.startDate, d.endDate);
        }
      } catch (e) {
        // One broken event doesn't take the rest of the calendar with it.
        console.warn('a calendar event', e);
      }
    }
    return out.sort((x, y) => x.start.getTime() - y.start.getTime());
  }
}

const cancelled = (e: ICAL.Event) => String(e.component.getFirstPropertyValue('status') ?? '').toUpperCase() === 'CANCELLED';

/** An all-day event is on its own dates wherever you are; the rest happen at a moment. */
const local = (t: ICAL.Time) => (t.isDate ? new Date(t.year, t.month - 1, t.day) : t.toJSDate());

/** What's on `day`, all-day events first. An event that runs past midnight shows on each of its days. */
export function eventsOn(events: CalendarEvent[], day: Date): DayEvent[] {
  const from = new Date(day.getFullYear(), day.getMonth(), day.getDate());
  const to = new Date(day.getFullYear(), day.getMonth(), day.getDate() + 1);
  const out: DayEvent[] = [];
  for (const event of events) {
    const { start, end } = event;
    if (start >= to || (end > start ? end <= from : start < from)) continue;
    const whole = event.allDay || (start <= from && end >= to);
    const startMinute = start <= from ? 0 : minuteOfDay(start);
    const endMinute = end >= to ? 1440 : minuteOfDay(end);
    out.push({ event, allDay: whole, startMinute, minutes: Math.max(0, endMinute - startMinute), timeOfDay: whole ? 'anytime' : timeOfDayFromMinute(startMinute) });
  }
  return out.sort((a, b) => Number(b.allDay) - Number(a.allDay) || a.startMinute - b.startMinute);
}

/** An event as a task of your own, so it can be ticked off, broken down or moved. */
export function taskFromEvent(e: DayEvent, day: Date, emoji: string, color: number): PlanTask {
  const key = dayKey(day);
  const task: PlanTask = {
    id: newId(), title: e.event.title, emoji, color, minutes: e.allDay ? 30 : Math.max(5, Math.min(600, e.minutes || 30)), timeOfDay: e.timeOfDay,
    repeatDays: [], date: key, startDate: key, excludedDates: [], notes: e.event.place ?? '', subtasks: [], createdAt: isoNow(),
  };
  if (!e.allDay) task.startMinute = e.startMinute;
  return task;
}
